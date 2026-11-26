/* ===========================================================================
   MOTOR DE ESCALA — lógica pura, sem React, sem banco, sem DOM.
   Recebe um objeto de estado, devolve decisões. Testado em scripts/engine.test.mjs
   =========================================================================== */

export type Nivel = 'titular' | 'reserva' | 'treino';
export type Status = 'pendente' | 'confirmado' | 'recusado' | 'furou';

/* AS QUATRO PALAVRAS DO ESTADO — uma fonte só.
   Auditoria técnica, 29/08/2026. Esta lista existia idêntica em
   app/escala/page.tsx e app/painel/page.tsx. Duas cópias do vocabulário do
   produto: nada impedia a escala dizer "falta confirmar" e o painel dizer
   outra coisa para o mesmo estado. Vocabulário é domínio, e domínio mora
   aqui — não na tela que por acaso precisou dele primeiro. */
export const SITUACOES: { v: Status; rot: string }[] = [
  { v: 'pendente', rot: 'falta confirmar' },
  { v: 'confirmado', rot: 'confirmou' },
  { v: 'recusado', rot: 'não pode' },
  { v: 'furou', rot: 'furou' },
];

/* Tipos de culto que a igreja tem hoje. O Follow é no sábado e não usa
   todas as áreas — por isso a função guarda em quais cultos ela entra. */
export type TipoCulto = 'domingo' | 'follow';

/* ---------------------------------------------------------------- sexo ---
   18/09/2026. Em 22/08 a decisão registrada foi "não existe campo de sexo, e
   não precisa": estacionamento é dos homens, e isso já estaria dito pela
   habilidade, porque sexo seria só mais um motivo de saber ou não fazer.

   Estava errado, e a liderança do Connect mostrou por quê: "mulher não pode
   acessar banheiro masculino e nem sala dos pastores". Isso não é saber
   fazer, é poder entrar. E a diferença importa no ponto em que o sistema
   decide sozinho:

   · habilidade é POR PESSOA, e alguém precisa marcar uma por uma. Vale
     enquanto um humano lembrar, para sempre, inclusive para quem se cadastrar
     amanhã pelo link público;
   · a regra do prédio vale para TODO MUNDO de uma vez, e o sistema consegue
     aplicá-la sem ninguém lembrar.

   Guardar como habilidade era pedir que a pessoa certa lembrasse toda vez. Em
   18/09 eu mesmo provei o custo disso: ao dividir o posto do Connect, copiei
   as 21 habilidades para as três vagas novas e, naquele instante, o sorteio
   passou a poder pôr uma mulher no banheiro masculino.

   `exigeSexo` fica na FUNÇÃO porque a restrição é do lugar, não da pessoa.
   Sexo não informado (undefined) NÃO entra em posto com exigência: é melhor a
   vaga ficar visivelmente vazia do que preenchida por chute.               */
export type Sexo = 'M' | 'F';
export const SEXOS: { v: Sexo; rot: string; plural: string }[] = [
  { v: 'M', rot: 'homem', plural: 'homens' },
  { v: 'F', rot: 'mulher', plural: 'mulheres' },
];

export type Funcao = {
  id?: string; nome: string; simultanea: boolean; ordem: number; ativa: boolean;
  tipos?: TipoCulto[];
  /* quem está escalado aqui preenche o relatório do dia pelo próprio link */
  relata?: boolean;
  /* o posto só aceita esse sexo. undefined = qualquer pessoa. */
  exigeSexo?: Sexo;
};
export type Voluntario = {
  id: string; nome: string; tel?: string; ativo: boolean;
  /* null = SEGUE o limitePadrao da equipe, que é a regra escrita na migração
     11. O tipo dizia `number` e a ponte grava `v.limite_mes` cru, que é nulo
     no banco: o compilador jurava que este campo sempre tinha número. */
  limiteMes: number | null;
  token?: string; funcoes: Record<string, Nivel>; indisponivel: string[];
  /* undefined = ninguém informou ainda. Não é "não importa": é "não sei". */
  sexo?: Sexo;
  /* false = a pessoa se cadastrou sozinha pelo link e o líder ainda não
     conferiu o nível que ela declarou. Não bloqueia nada: só destaca. */
  conferido?: boolean;
  /* 81 · true quando este vínculo nasceu pelo formulário público COLADO numa
     pessoa que JÁ existia (o telefone digitado já era de alguém). Enquanto
     for true, o banco recusa criar PIN por aqui: os quatro dígitos não
     provam identidade quando foi o próprio inscrito que os digitou.
     `nomeDaPessoa` é o nome que a identidade tem, para a tela poder mostrar
     os dois lado a lado — foi a divergência entre eles que ninguém via. */
  identidadeReivindicada?: boolean;
  nomeDaPessoa?: string | null;
  /* 102 · quando o vínculo ficou ativo pela primeira vez. null com ativo
     false = se cadastrou e ninguém liberou ainda (aguardando); data com ativo
     false = pausado por decisão. undefined = o banco ainda não tem a coluna,
     e a tela volta ao sinal antigo (`conferido`). */
  liberadoEm?: string | null;
  /* por área: true quando alguém do time conferiu o nível, false quando é só
     o que a pessoa declarou no cadastro. Área que não está aqui vale como
     conferida (é cadastro antigo, feito pelo líder). */
  confirmadas?: Record<string, boolean>;
  /* domingos em que a pessoa respondeu "posso". Quem não está nem aqui nem
     em indisponivel simplesmente não respondeu ainda. */
  disponivel?: string[];
};

/* 102 · se cadastrou e ninguém liberou ainda ("aguardando"), que é diferente
   de pausado: pausado é decisão de alguém, aguardando é decisão que falta.
   Sem a coluna (banco antes da 102) vale o sinal antigo, inativo e não
   conferido, que errava o caso do Elias (conferido e nunca liberado). */
export const esperaLiberacao = (v: Voluntario) =>
  !v.ativo && (v.liberadoEm === undefined ? v.conferido === false : v.liberadoEm === null);

/* Como cada pessoa respondeu a um domingo: 'posso', 'nao' ou 'mudo'.
   'mudo' não impede escalar (decisão do líder), só aparece na cobrança. */
export type Resposta = 'posso' | 'nao' | 'mudo';
export function respostaDe(v: Voluntario, data: string): Resposta {
  if ((v.indisponivel || []).includes(data)) return 'nao';
  if ((v.disponivel || []).includes(data)) return 'posso';
  return 'mudo';
}
/* -------------------------------------------------- compromisso da escala

   Nada aqui bloqueia o voluntário de desmarcar. Tirar o botão só trocaria um
   aviso com antecedência por uma ausência surpresa — mesma cadeira vazia, sem
   as horas de reação. O que cria compromisso é a confirmação valer alguma
   coisa: ficar registrada, aparecer para o grupo e cobrar quem desmarca em
   cima da hora a ajudar a resolver.                                          */

/* A HORA DO CULTO, EM MINUTOS DESDE A MEIA-NOITE.

   Até 20/09 esta conta usava `18:00` fixo, com o comentário "o culto é à
   noite". O culto é às 10h: `lib/igreja.ts` diz `cultoHora: '10h'`, corrigido
   pelo Arthur em 03/09 justamente porque a hora errada tinha circulado.

   Eram oito horas de erro, sempre para o lado de perdoar. Quem avisava às
   11h30 de domingo, hora e meia DEPOIS de o culto começar, era registrado com
   sete horas de antecedência. O limiar de 48h escondia isso na maioria dos
   casos, mas deslocava a fronteira: quem desmarcava sexta às 18h tinha 40h
   reais de aviso (tardio) e o sistema calculava 48 (não tardio). A ficha de
   compromisso que o líder usa para conversar com a pessoa errava exatamente
   no ponto que decide a conversa.

   Por que os números estão AQUI e não importados de `lib/igreja.ts`: este
   arquivo é lógica pura e não importa nada, de propósito, e
   `scripts/engine.test.mjs` o carrega cru pelo node, que não resolve import
   sem extensão. A cópia é conferida contra a fonte por
   `scripts/hora-do-culto.test.mjs`, que reprova se as duas divergirem. */
export const MIN_CULTO_DOMINGO = 10 * 60;   // 10h — IGREJA.cultoHora
/* O FOLLOW É ÀS 19H, TODO SÁBADO (dito pelo Arthur em 30/09/2026). Até
   aqui a hora não estava confirmada e o motor usava 18h como palpite; o
   nome da constante ficou para não mexer nos consumidores. A mesma hora
   está em `IGREJA.followHora`, e `scripts/hora-do-culto.test.mjs` reprova
   se os dois divergirem. */
export const MIN_FOLLOW_PALPITE = 19 * 60;

/** Hora de início deste dia, em minutos. Um evento com `inicio` informado
 *  manda; senão vale o tipo do dia. Aceita `19h30` e `HH:mm[:ss]` do banco.
 *  A ficha mantém precisão em minutos: segundos válidos são ignorados. */
export function minutosDoCulto(S: Estado, data: string): number {
  const inicio = S.escalas[data]?.inicio;
  const texto = String(inicio ?? '').trim();
  const m = /^(\d{1,2})h(\d{2})?$/.exec(texto);
  if (m) return +m[1] * 60 + (m[2] ? +m[2] : 0);
  const relogio = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(texto);
  if (relogio) return +relogio[1] * 60 + +relogio[2];
  return tipoDoDia(data) === 'follow' ? MIN_FOLLOW_PALPITE : MIN_CULTO_DOMINGO;
}

/* Horas entre a resposta e o culto.
   Sem respondido_em não dá para julgar, e aí não conta como tardio. */
export function horasDeAntecedencia(data: string, respondidoEm?: string | null, minutos = MIN_CULTO_DOMINGO) {
  if (!respondidoEm) return null;
  const quando = Date.parse(respondidoEm);
  const culto = Date.parse(`${data}T${d2(Math.floor(minutos / 60))}:${d2(minutos % 60)}:00-03:00`);
  if (Number.isNaN(quando) || Number.isNaN(culto)) return null;
  return Math.round((culto - quando) / 3600000);
}

/** Antecedência exata para consultar cobertura no link pessoal. Arredondar
 *  47h45 para 48h escondia a consulta que eu_quem_cobre já permite. O horário
 *  ausente segue seu contrato de 18h; `agora` permite testar sem banco. */
export function horasAteCulto(data: string, inicio?: string | null, agora = Date.now()) {
  return (Date.parse(`${data}T${(inicio || '18:00:00').slice(0, 8)}-03:00`) - agora) / 3600000;
}

/* Desmarque em cima da hora: recusou dentro da janela de horasTardio. */
export function desmarqueTardio(S: Estado, data: string, sl?: Slot | null) {
  if (!sl || sl.status !== 'recusado') return false;
  const h = horasDeAntecedencia(data, sl.respondidoEm, minutosDoCulto(S, data));
  return h !== null && h < (S.config.horasTardio ?? 48);
}

/* Ficha de compromisso de uma pessoa, para o líder conversar com dado
   na mão em vez de com sensação. */
export function fichaDe(S: Estado, vid: string) {
  let confirmou = 0, avisouAntes = 0, tardios = 0, furos = 0;
  for (const data of Object.keys(S.escalas)) {
    for (const sl of Object.values(S.escalas[data].slots || {})) {
      if (sl?.vid !== vid) continue;
      if (sl.status === 'confirmado') confirmou++;
      else if (sl.status === 'furou') furos++;
      else if (sl.status === 'recusado') {
        if (desmarqueTardio(S, data, sl)) tardios++; else avisouAntes++;
      }
    }
  }
  return { confirmou, avisouAntes, tardios, furos };
}

/* Vagas que ficaram abertas por desmarque tardio ou furo — é o que o líder
   precisa resolver AGORA, não na próxima vez que abrir o app. */
export function furosAbertos(S: Estado, hoje = hojeISO()) {
  const out: { data: string; funcao: string; vid: string; nome: string; tardio: boolean }[] = [];
  for (const data of Object.keys(S.escalas)) {
    if (data < hoje) continue;
    for (const [funcao, sl] of Object.entries(S.escalas[data].slots || {})) {
      if (!sl?.vid) continue;
      const tardio = desmarqueTardio(S, data, sl);
      if (sl.status === 'furou' || tardio) {
        out.push({ data, funcao, vid: sl.vid, nome: nomeDe(S, sl.vid), tardio });
      }
    }
  }
  return out.sort((a, b) => a.data < b.data ? -1 : 1);
}

/* Quem pode cobrir esta vaga neste domingo, do melhor para o pior:
   quem disse que pode, depois quem tem menos carga. Aprendiz fica de fora,
   porque cobrir buraco de última hora não é hora de treinar. */
export function quemPodeCobrir(S: Estado, data: string, funcao: string, qtd = 3) {
  /* quem desmarcou está "livre" naquele domingo, então sem isto ela voltava
     na lista como substituta de si mesma. */
  const vagou = new Set<string>();
  for (const [fn, sl] of Object.entries(S.escalas[data]?.slots || {})) {
    if (fn === funcao && sl?.vid && (sl.status === 'recusado' || sl.status === 'furou')) vagou.add(sl.vid);
  }
  /* UM ALARME FALSO, E POR QUE ELE FICA ESCRITO — 20/09/2026, tarde.

     Uma reauditoria levantou que `vagou` só olha a vaga que está sendo
     coberta, e que quem recusou OUTRO posto do mesmo domingo entraria na
     lista — porque `gerarDia` deixou de escrever a recusa em `v.indisponivel`
     e o `respostaDe` lá embaixo perdeu a informação.

     O raciocínio está certo e a conclusão está errada, e eu cheguei a
     "corrigir" antes de conferir. Quem fecha esse caso é `ocupadoNoDia`, duas
     camadas abaixo: `elegiveis` roda com `excluirOcupados: true`, e
     `ocupadoNoDia` casa QUALQUER slot do dia, de qualquer status, pulando só
     a própria `funcaoAlvo`. Então:

       recusou o posto ALVO   -> `vagou` pega;
       recusou OUTRO posto    -> `ocupadoNoDia` pega, porque ela continua
                                 ocupando aquele slot.

     E não há terceiro caso: só enxergamos recusa de quem está num slot.

     A prova de que a "correção" era inócua: com o filtro extra removido, as
     quatro asserções escritas para prová-lo passavam igual. Era teste vazio,
     escrito no mesmo dia em que passei um commit inteiro caçando testes
     vazios. Fica escrito aqui porque a próxima auditoria vai chegar ao mesmo
     raciocínio, e porque o caminho da conclusão vale mais que ela.

     A assimetria que SOBRA, e que é inerte: `vagou` pega `recusado` E
     `furou`; um filtro por recusa só pegaria `recusado`. Como `ocupadoNoDia`
     cobre os dois, não muda nada. */
  /* no modo da liderança, posto aberto é coberto por quem estiver livre no
     time; fora dele `aberto` não muda nada (ver `nivelNoSorteio`) */
  return candidatos(S, funcao, data, { excluirOcupados: true, ignorarLimite: true, aberto: !postoFechado(S, funcao) })
    .filter(c => !vagou.has(c.id))
    .map(c => {
      const v = S.voluntarios.find(x => x.id === c.id)!;
      return { id: c.id, nome: c.nome, tel: v?.tel || '', nivel: c.nivel,
               resposta: respostaDe(v, data), carga: c.carga };
    })
    .filter(c => c.resposta !== 'nao')
    .sort((a, b) =>
      (a.resposta === 'posso' ? 0 : 1) - (b.resposta === 'posso' ? 0 : 1)
      || a.carga - b.carga
      || porNome(a, b))
    .slice(0, qtd);
}

/* Resumo do dia para o líder: quem topou, quem recusou, quem sumiu. */
export function respostasDoDia(S: Estado, data: string) {
  const ativos = S.voluntarios.filter(v => v.ativo);
  const posso = ativos.filter(v => respostaDe(v, data) === 'posso');
  const nao = ativos.filter(v => respostaDe(v, data) === 'nao');
  const mudo = ativos.filter(v => respostaDe(v, data) === 'mudo');
  return { posso, nao, mudo, total: ativos.length };
}
export type Slot = {
  vid: string | null; status: Status; fixo: boolean; primeiraVez?: boolean;
  /* quando a pessoa respondeu (ISO com hora). É o que permite saber se o
     "não posso" veio com antecedência ou em cima da hora. */
  respondidoEm?: string | null;
  /* quando ESTA PESSOA entrou NESTA vaga (migração 38). Nulo nas linhas
     anteriores à migração: nulo é "não sei", nunca "é antigo". */
  escaladoEm?: string | null;
  /* 103 · de quem a vaga veio, quando ela passou por troca aceita no link do
     voluntário. Nulo quando a vaga mudou de outro jeito; undefined = o banco
     ainda não tem a coluna. */
  trocouDe?: string | null;
  /* 103 · quem o BANCO tinha nesta vaga quando a tela carregou. Só a ponte
     preenche, e só ela lê: é o que deixa salvar o dia sem desfazer uma troca
     que o voluntário aceitou depois de a tela abrir (`planoDoDia`). Vaga que
     o líder ou o sorteio refez nasce sem ele, porque é decisão nova. */
  vidNoBanco?: string | null;
};
/* =============================================================================
   116 · O DRESS CODE DO LOUVOR (26/10/2026)

   O líder do Louvor pediu, e o Arthur trouxe: definir antes como quem está
   escalado se veste em cada culto. O resto do dress code (a paleta, o
   formato, a IA) mora em lib/dress-code.ts; aqui ficam os tipos e o que a
   mensagem do grupo e a assinatura do envio precisam, porque o motor não
   importa nada.
   ============================================================================= */
export type CorDoDress = { hex: string; nome: string };
export type CombinacaoDoDress = { cores: CorDoDress[] };
export type ImagemDoDress = { caminho: string; ia?: boolean };
export type EstiloDoDress = 'social' | 'esporte-fino' | 'casual-arrumado' | 'casual' | 'tematico';
export type DressCode = {
  v: 1; id: string; atualizado_em?: string;
  combinacoes: CombinacaoDoDress[];
  estilo: EstiloDoDress | null;
  orientacoes: string;
  imagens: ImagemDoDress[];
};
/* `ingles`: o estilo no pedido à IA (lib/dress-code.ts). Calça sempre
   "full-length": com "chinos" solto, o gerador desenhou bermuda de sarja (a
   prova em produção, 27/10/2026). O líder muda isso nas orientações. */
export const ESTILOS: { chave: EstiloDoDress; nome: string; ingles: string }[] = [
  { chave: 'social', nome: 'Social', ingles: 'formal (blazer or dress shirt, full-length tailored trousers, or a midi dress)' },
  { chave: 'esporte-fino', nome: 'Esporte fino', ingles: 'smart casual (button-down or polo shirt, full-length chino trousers, clean shoes)' },
  { chave: 'casual-arrumado', nome: 'Casual arrumado', ingles: 'polished casual (plain tee or knit, full-length dark jeans, clean sneakers)' },
  { chave: 'casual', nome: 'Casual', ingles: 'casual (t-shirt, full-length jeans, sneakers)' },
  { chave: 'tematico', nome: 'Temático', ingles: "themed outfit (follow the leader's rules)" },
];
export const nomeDoEstilo = (e: string | null | undefined) => ESTILOS.find(x => x.chave === e)?.nome || null;
export const LIMITES_DO_DRESS = { combinacoes: 3, cores: 5, imagens: 8, orientacoes: 400, nomeDaCor: 30, bytes: 5 * 1024 * 1024, ladoMaior: 1600, iaPorDia: 12 };
const UUID_DO_DRESS = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CAMINHO_DO_DRESS = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/;
const HEX_DO_DRESS = /^#[0-9a-f]{6}$/;
export const caminhoDoDressValido = (c: unknown): c is string => typeof c === 'string' && CAMINHO_DO_DRESS.test(c);

/** O dress code que veio do banco, como a tela usa. Formato torto não chega
    (null): o banco já confere (dress_code_valido), e isto é a segunda trava. */
export function lerDressCode(x: unknown): DressCode | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, any>;
  if (typeof o.id !== 'string' || !UUID_DO_DRESS.test(o.id) || !Array.isArray(o.combinacoes) || !o.combinacoes.length) return null;
  const L = LIMITES_DO_DRESS;
  const combinacoes: CombinacaoDoDress[] = [];
  for (const c of o.combinacoes.slice(0, L.combinacoes)) {
    const cores = (Array.isArray(c?.cores) ? c.cores : [])
      .filter((k: any) => k && typeof k.hex === 'string' && HEX_DO_DRESS.test(k.hex) && typeof k.nome === 'string' && k.nome.trim())
      .slice(0, L.cores)
      .map((k: any) => ({ hex: k.hex, nome: k.nome.trim().slice(0, L.nomeDaCor) }));
    if (cores.length) combinacoes.push({ cores });
  }
  if (!combinacoes.length) return null;
  const estilo = ESTILOS.some(e => e.chave === o.estilo) ? (o.estilo as EstiloDoDress) : null;
  const orientacoes = typeof o.orientacoes === 'string' ? o.orientacoes.slice(0, L.orientacoes) : '';
  const imagens = (Array.isArray(o.imagens) ? o.imagens : [])
    .filter((im: any) => caminhoDoDressValido(im?.caminho))
    .slice(0, L.imagens)
    .map((im: any) => (im.ia === true ? { caminho: im.caminho, ia: true } : { caminho: im.caminho }));
  return { v: 1, id: o.id, atualizado_em: typeof o.atualizado_em === 'string' ? o.atualizado_em : undefined, combinacoes, estilo, orientacoes, imagens };
}
export const linkDoDressCode = (site: string, id: string) => `${site.replace(/\/+$/, '')}/dress/${id}`;

const combinacaoEmTexto = (c: CombinacaoDoDress) => c.cores.map(k => k.nome.trim()).join(' + ');
/* orientações: as quebras do líder viram frases na mesma linha */
const orientacoesEmLinha = (t: string) => t.split('\n').map(x => x.trim()).filter(Boolean).join(' ');

/** As linhas do bloco DRESS CODE da mensagem do WhatsApp. `site`: o
    endereço público (https://guiaservir.com); sem ele, sem a linha do link. */
export function linhasDoDressCode(d: DressCode, site?: string | null): string[] {
  const L = ['DRESS CODE'];
  d.combinacoes.forEach((c, i) => L.push(i === 0 ? combinacaoEmTexto(c) : `ou ${combinacaoEmTexto(c)}`));
  const estilo = nomeDoEstilo(d.estilo);
  const ori = orientacoesEmLinha(d.orientacoes || '');
  if (estilo || ori) L.push([estilo ? `${estilo}.` : '', ori].filter(Boolean).join(' '));
  if (site) L.push(`${d.imagens.length ? 'Cores e inspirações' : 'Ver as cores'}: ${linkDoDressCode(site, d.id)}`);
  return L;
}

/** O pedaço do dress code na assinatura do envio. É o texto do bloco SEM o
    endereço (o da tela e o do robô são de ambientes diferentes e não podem
    dar assinaturas diferentes), mais o que muda o texto do link: o id e se
    há imagens. Imagem nova não pede mensagem nova: ela aparece no link que
    já foi para o grupo. */
export function parteDaAssinaturaDoDress(d: DressCode): string {
  return `${linhasDoDressCode(d, null).join('/')}|${d.id}|${d.imagens.length ? 'i' : '-'}`;
}

export type Dia = {
  cultoId?: string; slots: Record<string, Slot>; plantao: string[]; obs: string;
  /* relatório que o líder escalado escreve no fim do culto */
  relatorio?: string; problemas?: string; relatadoEm?: string | null; relatadoPor?: string | null;
  /* EVENTO ESPORÁDICO (migração 54) — nome do evento quando este dia NÃO é da
     programação fixa. Nulo/ausente = domingo ou Follow, como sempre.

     É por este campo, e não pela data, que o motor sabe que o dia é evento:
     `tipoDoDia()` só olha o dia da semana, e um evento pode cair em qualquer
     dia — inclusive num domingo, junto com o culto. */
  evento?: string;
  /* horário de início, quando informado. É a "hora" do pedido do Arthur. */
  inicio?: string | null;
  /* o setlist do culto: os links das playlists (migração 100). Só vale
     quando o ministério liga o repertório nos Ajustes. */
  repertorio?: Repertorio;
  /* 105 · a ordem do culto deste ministério: músicas com tom, BPM e cifra, e
     os momentos, com a duração de cada um. Vale com o repertório ligado. */
  ordem?: ItemOrdem[];
  /* 108 · QUEM É DE FORA DA LISTA, POR POSTO (nome da função → texto):
     "Guest", "Guest Rafa", o técnico de som que é de outro ministério.
     Vai na mensagem do grupo como está escrito, sem situação, e o posto
     conta como coberto. Só vale enquanto ninguém da lista está no posto
     (ver `convidadoNoPosto`). */
  convidados?: Record<string, string>;
  /* 116 · o dress code do culto (só o Louvor): as cores, o estilo, as
     orientações e as imagens de inspiração. Vai na mensagem do grupo. */
  dressCode?: DressCode;
};
/* 119 · O CULTO EXTRA NO DIA QUE JÁ TEM CULTO (26/11/2026). Um evento deste
   ministério num domingo ou num sábado de Follow, com hora própria (o Culto
   das Mulheres, sábado às 10h, no dia do Follow às 19h). Mora FORA de
   `escalas`, que é um dia por data: dentro dela, ele engolia o culto do dia
   (ver `lib/culto-extra.ts`). */
export type CultoExtra = Dia & { cultoId: string; data: string; evento: string };
export type Config = {
  limitePadrao: number; janelaCarga: number; plantaoQtd: number;
  prazoConfirmacao: string; saudacao: string; rodape: string;
  /* desmarcar com menos de X horas do culto conta como "em cima da hora".
     Não bloqueia nada: entra no histórico e dispara a busca por substituto. */
  horasTardio: number;
  /* os grupos do WhatsApp por área (banda, vocal, som...), com as funções de
     cada um. Mora dentro de `config.dados`, que já é JSON: não pede coluna
     nova nem migração. Ausente = o ministério só tem o grupo geral. */
  grupos?: GrupoZap[];
  /* o setlist de cada culto no link de quem serve (pedido do Louvor,
     01/10/2026). Desligado = o ministério não vê nada disso. */
  repertorio?: boolean;
  /* QUEM ESCOLHE O POSTO (pedido do Connect, 13/10/2026). Ligado, o que a
     pessoa marcou no cadastro vira preferência e a liderança distribui: ver
     `nivelNoSorteio`. Ausente = cada um entra só onde marcou, como sempre. */
  distribuir?: boolean;
  /* com `distribuir`: os postos em que o sorteio só põe quem a liderança
     marcou (habilidade conferida). Id da função, ou o nome (harness e linha
     antiga), como em `GrupoZap.funcoes`. */
  postosFechados?: string[];
  /* 19/11/2026 · O SÁBADO PEQUENO: no Follow, escala completa ou só os
     postos da escala pequena, sábado a sábado (ver `postosDoSabadoPequeno`).
     Ausente ou null = todo sábado com a escala completa, como sempre. */
  sabadoPequeno?: SabadoPequeno | null;
};
/* GRUPOS POR ÁREA NO WHATSAPP — 01/10/2026.

   Pedido do Arthur: "o gestor copia uma única escala e manda só no grupo
   geral. O sistema poderia gerar a mensagem de cada grupo/departamento, já
   com a parte dele". O WhatsApp não deixa site nenhum postar nem escolher um
   grupo comum, então o sistema faz a parte que dá: monta o texto de cada
   grupo e abre o WhatsApp com ele pronto; o líder só toca no grupo.

   `funcoes` guarda o id da função (o nome é a segunda chave, para o harness e
   para linha antiga sem id): renomear "Teclado" para "Teclas" não pode tirar a
   função do grupo em silêncio. Uma função pode estar em mais de um grupo. */
export type GrupoZap = { id: string; nome: string; funcoes: string[] };

/* =============================================================================
   O REPERTÓRIO DO CULTO — 01/10/2026.

   Pedido do Louvor, pelo Arthur: quem entra no site para confirmar a escala
   já deveria achar ali o setlist do dia. Quem lidera monta a playlist no
   Spotify e no Deezer, e uma no YouTube "para quem não usa nenhuma das duas",
   e cola os três links no culto. Cada pessoa escalada vê os três botões na
   própria página, e a mensagem do grupo passa a levar os links.

   SÓ LINK DE PLAYLIST, E SÓ DAS TRÊS. O link vira um botão na página de
   gente que não é do time de tecnologia: `javascript:` ou um endereço
   qualquer ali seria um botão que faz outra coisa. Então só `https://`, só os
   domínios de cada plataforma (inclusive os links curtos que o app do
   celular gera ao compartilhar) e no máximo 500 caracteres. O banco confere
   o mesmo (migração 100), para nada passar por fora da tela.
   ============================================================================= */
export type Repertorio = { spotify?: string; deezer?: string; youtube?: string };
export type ChaveRepertorio = keyof Repertorio;
export const PLATAFORMAS: { chave: ChaveRepertorio; nome: string; dominios: string[] }[] = [
  { chave: 'spotify', nome: 'Spotify', dominios: ['open.spotify.com', 'spotify.link', 'spotify.app.link'] },
  { chave: 'deezer', nome: 'Deezer', dominios: ['deezer.com', 'deezer.page.link', 'link.deezer.com', 'dzr.page.link'] },
  { chave: 'youtube', nome: 'YouTube', dominios: ['youtube.com', 'youtu.be', 'music.youtube.com'] },
];

/** O link colado, conferido: '' quando o campo ficou vazio (apagar vale). */
export function normalizarLinkRepertorio(chave: ChaveRepertorio, texto: string):
  { ok: true; url: string } | { ok: false; erro: string } {
  const p = PLATAFORMAS.find(x => x.chave === chave)!;
  let t = (texto || '').trim();
  if (!t) return { ok: true, url: '' };
  /* quem copia da barra do celular às vezes leva sem o https */
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t.replace(/^\/+/, '');
  let u: URL;
  try { u = new URL(t); } catch { return { ok: false, erro: `Isso não é um link. Cole o link da playlist do ${p.nome}.` }; }
  if (u.protocol !== 'https:') return { ok: false, erro: `Cole o link do ${p.nome} que começa com https://.` };
  const host = u.hostname.toLowerCase();
  if (!p.dominios.some(d => host === d || host.endsWith('.' + d)))
    return { ok: false, erro: `Esse link não é do ${p.nome}. Cole o link da playlist do ${p.nome}.` };
  const url = u.toString();
  if (url.length > 500) return { ok: false, erro: 'Esse link é comprido demais. Use o botão Compartilhar da playlist.' };
  return { ok: true, url };
}

/** Os links que podem virar botão, na ordem das plataformas. */
export function linksDoRepertorio(rep?: Repertorio | null): { chave: ChaveRepertorio; nome: string; url: string }[] {
  if (!rep || typeof rep !== 'object') return [];
  const out: { chave: ChaveRepertorio; nome: string; url: string }[] = [];
  for (const p of PLATAFORMAS) {
    const v = (rep as any)[p.chave];
    if (typeof v !== 'string' || !v) continue;
    const r = normalizarLinkRepertorio(p.chave, v);
    if (r.ok && r.url) out.push({ chave: p.chave, nome: p.nome, url: r.url });
  }
  return out;
}

/** O repertório do dia que a mensagem e a página mostram (vazio com ele desligado). */
export function repertorioDoDia(S: Estado, data: string) {
  return S.config.repertorio ? linksDoRepertorio(S.escalas[data]?.repertorio) : [];
}

/* =============================================================================
   105 · A ORDEM DO CULTO — 02/10/2026. O tipo mora aqui porque é domínio
   (a tela, a ponte e a mensagem falam dele); a conferência, o conserto do que
   a pessoa digita e a conta das horas moram em `lib/ordem-do-culto.ts`.
   ============================================================================= */
export type TipoItemOrdem = 'musica' | 'momento';
export type ItemOrdem = {
  t: TipoItemOrdem;
  titulo: string;
  artista?: string;
  tom?: string;
  bpm?: number;
  /** 111 · o compasso, como o músico escreve: '4/4', '6/8', '12/8' */
  compasso?: string;
  cifra?: string;
  /** 111 · o caminho do PDF da letra no armário `letras` do Storage:
      '<id do ministério>/<id do arquivo>.pdf' */
  letra?: string;
  quem?: string;
  /** a duração do item de antes da 111, em minutos inteiros */
  min?: number;
  /** 111 · a duração em segundos (a música em minuto e segundo: 4:35).
      Um item leva `min` OU `seg`, nunca os dois. */
  seg?: number;
  nota?: string;
};
/** 111 · a duração do item em segundos, venha ela em segundos ou em minutos
    (o item de antes); undefined quando o item não tem duração */
export function segundosDoItem(it: Pick<ItemOrdem, 'min' | 'seg'>): number | undefined {
  if (typeof it.seg === 'number' && it.seg > 0) return it.seg;
  if (typeof it.min === 'number' && it.min > 0) return it.min * 60;
  return undefined;
}
/** as músicas da ordem do dia, na ordem do culto (vazio com o repertório desligado) */
export function musicasDoDia(S: Estado, data: string): ItemOrdem[] {
  if (!S.config.repertorio) return [];
  return (S.escalas[data]?.ordem || []).filter(i => i?.t === 'musica' && !!i.titulo);
}
/** a linha da música na mensagem do grupo: '1. Canção A (E, 67 BPM) Lead - Lia'

    A MENSAGEM SAI COMO O LOUVOR ESCREVE — 02/10/2026, noite. O Arthur mandou
    a escala de domingo copiada do grupo do Louvor: "as mensagens tem que
    sair assim". Cada música é '1. Canção A (E, 67 BPM) Lead - Lia': o tom e
    o BPM entre parênteses e quem conduz como "Lead". Era assim desde a 105,
    sem o Lead; à tarde do mesmo dia eu tinha trocado para '1. Canção A · Tom E ·
    67 BPM', lendo na sugestão do Louvor um formato que ela não pedia (ela
    falava do lugar das informações, que é a página de quem serve). Voltou. */
export function linhaDaMusica(it: ItemOrdem, n: number): string {
  const p: string[] = [];
  if (it.tom) p.push(it.tom);
  if (it.bpm) p.push(`${it.bpm} BPM`);
  /* 111 · o compasso fica ao lado do BPM, como na tela: '(E, 67 BPM, 6/8)' */
  if (it.compasso) p.push(it.compasso);
  return `${n}. ${it.titulo}${p.length ? ` (${p.join(', ')})` : ''}${it.quem ? ` Lead - ${it.quem}` : ''}`;
}
/** as observações das músicas: a nota de cada uma, com o número dela
    ('3. Escape: medley começando da ponte de outra música') */
export function observacoesDasMusicas(mus: ItemOrdem[]): string[] {
  return mus.map((it, i) => (it.nota ? `${i + 1}. ${it.titulo}: ${it.nota}` : '')).filter(Boolean);
}

/* =============================================================================
   108 · QUEM É DE FORA DA LISTA NO POSTO — 02/10/2026.

   Na escala do Louvor, DIRIGENTE é "Guest Rafa", GUITARRA, BATERIA e
   TECLADO são "Guest" e o SOM é alguém de outro ministério, sem situação. O
   sistema só sabia dizer "*** PRECISO DE ALGUÉM ***" nesses postos, e o
   líder reescrevia a mensagem à mão antes de mandar.

   Agora o posto pode levar um texto de quem é de fora da lista. Ele vai na
   mensagem como está escrito, sem "(confirmou)" nem "(falta confirmar)",
   porque essa pessoa não confirma pelo link; e o posto conta como coberto:
   não é vaga, o sorteio não mexe nele e ninguém é chamado para cobrir.

   Pessoa da lista no posto vale mais que o texto: se as duas coisas
   existirem ao mesmo tempo (um convite aceito no link depois de o líder
   escrever o nome, por exemplo), quem está escalado é quem aparece.
   ============================================================================= */
export const CONVIDADO_TETO = 60;
/** o texto que o banco aceita (108, `convidados_validos`): aparado, de 1 a 60
    letras, sem quebra de linha nem tabulação */
export function textoDeConvidadoValido(s: unknown): s is string {
  return typeof s === 'string' && s.length > 0 && s.length <= CONVIDADO_TETO
    && s === s.trim() && !/[\u0000-\u001f\u007f]/.test(s);
}
/** quem é de fora da lista neste posto ('' quando há alguém da lista nele,
    ou quando não há texto) */
export function convidadoNoPosto(S: Estado, data: string, funcao: string): string {
  const dia = S.escalas[data];
  if (!dia || dia.slots?.[funcao]?.vid) return '';
  return (dia.convidados?.[funcao] || '').trim();
}
/** o dia tem alguém: da lista em algum posto, ou de fora da lista */
export function diaTemGente(S: Estado, data: string): boolean {
  const dia = S.escalas[data];
  if (!dia) return false;
  return Object.values(dia.slots || {}).some(s => !!s?.vid)
    || Object.keys(dia.convidados || {}).some(fn => !!convidadoNoPosto(S, data, fn));
}

/* A SAUDAÇÃO PELA HORA — 02/10/2026, noite.

   A saudação é um texto fixo dos Ajustes ("Boa noite galera", o padrão), e a
   escala do Louvor chegou ao Arthur com "Boa tarde galera": quem manda à
   tarde trocava a primeira palavra à mão. Quando o texto começa com "Bom
   dia", "Boa tarde" ou "Boa noite", essa parte segue a hora de Brasília em
   que a mensagem é montada (5h, 12h, 18h); o resto fica como o líder
   escreveu. Saudação que não começa assim ("Fala, time!") não muda. */
export function saudacaoNaHora(texto: string, agora: Date = new Date()): string {
  const m = /^\s*(bom\s+dia|boa\s+tarde|boa\s+noite)\b/i.exec(texto || '');
  if (!m) return texto || '';
  const hora = +new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23',
  }).format(agora);
  const certa = hora >= 5 && hora < 12 ? 'bom dia' : hora >= 12 && hora < 18 ? 'boa tarde' : 'boa noite';
  /* a caixa de quem escreveu: "Boa tarde", "boa tarde" ou "BOA TARDE" */
  const orig = m[1];
  const caixa = orig === orig.toUpperCase() ? certa.toUpperCase()
    : orig[0] === orig[0].toUpperCase() ? certa[0].toUpperCase() + certa.slice(1) : certa;
  return texto.replace(m[0], m[0].replace(orig, caixa));
}

/* A REGRA DO BANCO (`ordem_valida`, 105), IGUAL. É o que decide o que da
   ordem chega à tela: o que o banco aceitaria passa IGUAL (senão a tela
   salvaria por cima de uma ordem "diferente" e o banco responderia MUDOU sem
   ninguém ter mexido), e o resto não passa. Mora aqui, e não em
   `lib/ordem-do-culto.ts`, porque a ponte precisa dela e só importa do motor. */
export const ORDEM_MAX_ITENS = 40;
export const ORDEM_TETO = { titulo: 80, artista: 60, quem: 40, nota: 140 } as const;
export const ORDEM_BPM = [30, 300] as const;
export const ORDEM_MIN = [1, 240] as const;
/** 111 · a duração em segundos: até 4 horas */
export const ORDEM_SEG = [1, 14400] as const;
const CONTROLE_DA_ORDEM = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
export const tomValido = (t: unknown): t is string => typeof t === 'string' && /^[A-G](#|b)?m?$/.test(t);
/** 111 · o compasso que o banco aceita: de 1 a 16 tempos, figura 2, 4, 8 ou 16 */
export const compassoValido = (c: unknown): c is string =>
  typeof c === 'string' && /^([1-9]|1[0-6])\/(2|4|8|16)$/.test(c);
const UUID_MINUSCULO = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const LETRA_DO_BANCO = new RegExp(`^${UUID_MINUSCULO}/${UUID_MINUSCULO}\\.pdf$`);
/** 111 · o caminho da letra no armário: '<uuid do ministério>/<uuid>.pdf', e
    nada além disso (o botão de baixar nunca aponta para fora do armário) */
export const letraValida = (s: unknown): s is string => typeof s === 'string' && LETRA_DO_BANCO.test(s);
export const inteiroEntre = (n: unknown, a: number, b: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= a && n <= b;
/** texto que o banco aceita: aparado, não vazio, sem controle, dentro do teto
    (o teto contado letra por letra, como o banco conta, e não em UTF-16) */
export function textoDaOrdemValido(s: unknown, teto: number): s is string {
  return typeof s === 'string' && s !== '' && s === s.trim() && !CONTROLE_DA_ORDEM.test(s) && [...s].length <= teto;
}
const CIFRA_DO_BANCO = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(:[0-9]{1,5})?([/?#].*)?$/i;
/** o link da cifra que vira botão: https de um domínio de verdade, sem
    usuário@, sem IP, sem espaço, aspas, sinal de tag nem barra invertida */
export function cifraValida(s: unknown): s is string {
  return typeof s === 'string' && s.length <= 500 && CIFRA_DO_BANCO.test(s)
    && !/[\s<>"'\\]/.test(s) && !CONTROLE_DA_ORDEM.test(s);
}
/** o item que veio do banco: igual, ou null quando o banco o recusaria */
export function itemDoBanco(x: unknown): ItemOrdem | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if (o.t !== 'musica' && o.t !== 'momento') return null;
  if (!textoDaOrdemValido(o.titulo, ORDEM_TETO.titulo)) return null;
  /* 111 · a duração é uma só: em minutos (o item de antes) ou em segundos */
  if ('min' in o && 'seg' in o) return null;
  const it: ItemOrdem = { t: o.t, titulo: o.titulo };
  for (const k of Object.keys(o)) {
    const v = o[k];
    switch (k) {
      case 't': case 'titulo': break;
      case 'artista': if (it.t !== 'musica' || !textoDaOrdemValido(v, ORDEM_TETO.artista)) return null; it.artista = v; break;
      case 'quem': if (!textoDaOrdemValido(v, ORDEM_TETO.quem)) return null; it.quem = v; break;
      case 'nota': if (!textoDaOrdemValido(v, ORDEM_TETO.nota)) return null; it.nota = v; break;
      case 'tom': if (it.t !== 'musica' || !tomValido(v)) return null; it.tom = v; break;
      case 'bpm': if (it.t !== 'musica' || !inteiroEntre(v, ORDEM_BPM[0], ORDEM_BPM[1])) return null; it.bpm = v; break;
      case 'compasso': if (it.t !== 'musica' || !compassoValido(v)) return null; it.compasso = v; break;
      case 'min': if (!inteiroEntre(v, ORDEM_MIN[0], ORDEM_MIN[1])) return null; it.min = v; break;
      case 'seg': if (!inteiroEntre(v, ORDEM_SEG[0], ORDEM_SEG[1])) return null; it.seg = v; break;
      case 'cifra': if (it.t !== 'musica' || !cifraValida(v)) return null; it.cifra = v; break;
      case 'letra': if (it.t !== 'musica' || !letraValida(v)) return null; it.letra = v; break;
      default: return null;
    }
  }
  return it;
}
/** a ordem que veio do banco, só com o que vale (até 40 itens) */
export function ordemDoBanco(x: unknown): ItemOrdem[] {
  if (!Array.isArray(x)) return [];
  const out: ItemOrdem[] = [];
  for (const i of x) { const it = itemDoBanco(i); if (it) out.push(it); }
  return out.slice(0, ORDEM_MAX_ITENS);
}
export type Estado = {
  /* CAMPO FANTASMA, AGORA DECLARADO — auditoria 29/08/2026.
     `ponte.ts` e `demo.ts` escreviam isto com `(S as any).temAcesso = ...`:
     um campo que existe em execução e não existe no tipo. Quem lê `Estado`
     não sabia que ele estava lá, e o compilador não avisaria se alguém
     escrevesse `temacesso` minúsculo em vez de `temAcesso`.
     Hoje NINGUÉM lê este campo — o Shell decide "sem acesso" por `souLider()`.
     Fica declarado, e não apagado, porque o custo de declarar é zero e apagar
     um campo que a ponte preenche é o tipo de limpeza que quebra na semana
     seguinte. Se em três meses continuar sem leitor, aí sim ele sai. */
  temAcesso?: boolean;
  funcoes: Funcao[]; voluntarios: Voluntario[];
  escalas: Record<string, Dia>; config: Config;
  /* 119 · os cultos extras deste ministério (ver `CultoExtra`), em ordem de
     data e hora. Ausente = nenhum, como sempre foi. */
  extras?: CultoExtra[];
  /* nome do ministério dono deste estado — usado nos textos que o voluntário lê */
  equipe?: string;
  /* o que o banco já sabe guardar além do de sempre. `convidados`: a 108
     (culto_obs.convidados) está no banco; sem ela, a tela não oferece
     "Escrever um nome" (ver `ponte.ts`, `montarEstado`). */
  recursos?: { convidados?: boolean };
};

/* o rodapé padrão até 01/10/2026 (ver msgEscala) */
export const RODAPE_ANTIGO = 'Confirma no seu link pessoal até {PRAZO}. Quem não puder, avisa agora e já indica o substituto.';
export const CONFIG_PADRAO: Config = {
  limitePadrao: 2, janelaCarga: 90, plantaoQtd: 1,
  /* o dia antes de cada culto (ver prazoDoDia) */
  prazoConfirmacao: 'véspera',
  horasTardio: 48,
  saudacao: 'Boa noite galera',
  rodape: 'Confirma até {PRAZO}. Quem não puder, avisa agora e já indica o substituto.',
};

export const estadoVazio = (): Estado => ({
  funcoes: [], voluntarios: [], escalas: {}, config: { ...CONFIG_PADRAO },
});

/* ---------------------------------------------------------------- datas --- */
const d2 = (n: number) => String(n).padStart(2, '0');
export const isoDe = (y: number, m: number, d: number) => `${y}-${d2(m)}-${d2(d)}`;
const DIA = 86400000;
const t = (s: string) => Date.parse(s + 'T00:00:00Z');
export const diffDias = (a: string, b: string) => Math.round((t(b) - t(a)) / DIA);
export function addDias(s: string, n: number) {
  const dt = new Date(t(s) + n * DIA);
  return isoDe(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
export const hojeISO = () => { const d = new Date(); return isoDe(d.getFullYear(), d.getMonth() + 1, d.getDate()); };

/* O PRAZO PARA CONFIRMAR, DITO PARA CADA CULTO — 01/10/2026.

   O prazo era um texto fixo do ministério ("quinta-feira") que entra na frase
   "Confirma até ___". Com as escalas indo para os grupos sozinhas 2 dias
   antes (quinta para o Follow de sábado, sexta para o domingo), a mensagem de
   sexta dizia "Confirma até quinta-feira": um prazo que já passou.

   "véspera" (e o campo vazio) vira o dia antes de cada culto, pelo nome:
   "sexta-feira" para o Follow de sábado, "sábado" para o domingo. Qualquer
   outro texto é do líder e vai como ele escreveu. */
const NOME_DO_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export function prazoDoDia(S: { config: { prazoConfirmacao?: string } }, data: string) {
  const p = (S.config.prazoConfirmacao || '').trim();
  if (p && !/^v[eé]spera\b/i.test(p)) return p;
  return NOME_DO_DIA[new Date(t(addDias(data, -1)) + DIA / 2).getUTCDay()];
}
export const fmtDia = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export const fmtLongo = (s: string) => `${+s.slice(8, 10)} de ${MESES[+s.slice(5, 7) - 1]}`;

/* =============================================================================
   QUE DIA É ESSE, DITO PARA A PESSOA QUE VAI SERVIR — 71, 21/09/2026

   Esta regra morava solta dentro de `app/eu/[token]/page.tsx`, que é um
   componente de cliente: nenhum teste conseguia importá-la, e ela é a frase
   que manda a pessoa sair de casa num dia. É o mesmo motivo que tirou
   `decisaoDoRobo`, `avisarDiaSemNinguem` e `bancoAtrasado` de dentro de um
   `if` no meio de um laço e trouxe para cá.

   O QUE ESTAVA ERRADO. A tela escrevia `ehSabado(s) ? 'sábado (Follow)' :
   'domingo'` — quer dizer: TUDO que não é sábado virava "domingo". Só que
   evento esporádico, por construção, NUNCA cai num domingo nem no sábado de
   Follow: `culto_guarda` recusa os dois com `DIA_DE_CULTO`. Logo todo evento
   caía no `else` e era anunciado como domingo.

   Medido em 21/09/2026: evento da Mídia numa QUARTA, 07/10, e a tela da
   voluntária dizia "domingo, 7 de outubro", sem o nome do evento. A tela da
   líder acerta isso desde a 54; a da pessoa que ia servir, não.

   A REGRA, em uma frase: dia com evento é chamado pelo dia da semana que ele
   realmente é, e com o nome do evento na frente; dia sem evento é o culto da
   igreja, e aí sábado é o Follow e o resto é domingo. */
const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/* MEIO-DIA UTC DE PROPÓSITO, e esta é a SEGUNDA camada, não a primeira.

   A data vem do banco como 'AAAA-MM-DD'. Quem protege o dia hoje são os
   acessores `getUTC*` logo abaixo: com eles, `new Date('2026-10-04')` e
   `new Date('2026-10-04T12:00:00Z')` respondem o mesmo dia em qualquer fuso,
   e `scripts/dia-longo.test.mjs` mostra isso medido — sabotar só o meio-dia
   passa verde, sabotar os acessores reprova.

   O meio-dia fica porque a primeira camada é frágil por natureza: basta
   alguém escrever `dt.getDate()` numa linha nova (é o que a mão escreve
   primeiro) para o Acre passar a ver o dia anterior, e aí o domingo vira
   "sábado (Follow)". Com o meio-dia, esse erro custa nada de UTC-11 a
   UTC+11, que cobre o Brasil inteiro com folga.

   As duas camadas protegem a mesma coisa, então nenhum teste de
   comportamento consegue separar uma da outra. Por isso `paraTeste` abaixo
   expõe esta linha diretamente — mesmo motivo do `paraTeste` em lib/pix.ts. */
const noMeioDia = (s: string) => new Date(s + 'T12:00:00Z');
export const ehSabadoDeCulto = (s: string) => noMeioDia(s).getUTCDay() === 6;
export const diaLongo = (s: string, evento?: string | null) => {
  const dt = noMeioDia(s);
  const q = evento ? DIAS_DA_SEMANA[dt.getUTCDay()]
          : ehSabadoDeCulto(s) ? 'sábado (Follow)' : 'domingo';
  const quando = `${q}, ${dt.getUTCDate()} de ${MESES[dt.getUTCMonth()]}`;
  return evento ? `${evento} · ${quando}` : quando;
};
/* só para o teste enxergar a camada de baixo (ver o comentário de `noMeioDia`) */
export const paraTesteDeDia = { noMeioDia };

/* =============================================================================
   QUEM SERVE COM VOCÊ: GENTE, E NÃO LINHA — 75, 21/09/2026

   `eu_quem_serve` devolve UMA LINHA POR POSTO, e isso está certo: a lista
   quer mostrar quem faz o quê. A tela do voluntário então escrevia
   `juntos.length - 1` como "mais N pessoas" e listava o mesmo nome uma vez
   por posto.

   Medido em 21/09, num banco nascido do repositório: um culto com UMA pessoa
   escalada em DOIS postos. A tela escreveu "Quem serve com você — mais 1
   pessoa" e listou "Você" duas vezes. A pessoa está sozinha naquele dia e a
   tela diz que tem companhia; se for a primeira vez dela, ela chega
   procurando alguém que não existe.

   Esta função mora aqui, e não dentro do componente, pelo motivo de sempre
   neste repositório: regra que decide o que a pessoa lê não pode viver solta
   num `.tsx` onde nenhum teste alcança. É o mesmo caminho de `diaLongo`.

   DUAS DECISÕES QUE PRECISAM ESTAR ESCRITAS:

   · o agrupamento é pelo NOME, porque é o que `eu_quem_serve` devolve. Dois
     voluntários homônimos na mesma área viram uma linha só — e isso é menos
     errado que a contagem inflada, porque a lista serve para a pessoa achar
     alguém quando chegar, e dois nomes iguais já não resolviam isso. O dia
     em que `eu_quem_serve` devolver id, este agrupamento passa a ser por id.

   · o status que sobra vem de uma PRECEDÊNCIA declarada, e não da ordem de
     chegada. A primeira versão fazia `if (j.status === 'pendente')` e só
     isso: qualquer outro par mantinha quem chegou primeiro. Medido na
     reauditoria de 21/09:

         [{Ana,VOCAL,furou}, {Ana,TECLADO,confirmado}]  ->  "furou"
         [{Ana,TECLADO,confirmado}, {Ana,VOCAL,furou}]  ->  "confirmado"

     e quem decide a ordem é o `order by f.ordem` de `eu_quem_serve`. O
     comentário dizia "o mais aberto" e o código não implementava ordem
     nenhuma. Hoje a tela só desenha algo para `pendente`, então ainda não
     aparece — é armadilha, não defeito vivo, e por isso fica consertada com
     regra escrita em vez de deixada como está.

     A ordem é "a notícia menos boa ganha": quem furou um posto e confirmou
     outro não é uma pessoa confirmada, e quem não respondeu um posto ainda
     está decidindo o dia.

   · o agrupamento é por NOME **e por `eu`**. Homônimas na mesma área são
     raras e existem, e juntar "você" com outra pessoa de mesmo nome faria a
     contagem cair para zero e a seção sumir — o defeito original ao
     contrário, escondendo gente que está lá. Enquanto `eu_quem_serve` não
     devolver id, separar por `eu` é o que dá para fazer sem inventar dado. */
export type ServeCom = { nome: string; funcao: string; eu: boolean; status: string };
export type ServeComAgrupado = { nome: string; funcoes: string[]; eu: boolean; status: string };
/* menor = mais "aberto". Status que não está aqui entra como neutro (2):
   status novo no banco não pode mudar o que a tela já afirma. */
const PESO_STATUS: Record<string, number> = { furou: 0, pendente: 1, confirmado: 3 };
const pesoDe = (s: string) => PESO_STATUS[s] ?? 2;
/* =============================================================================
   O RÓTULO CURTO E A HORA DO DIA — 78, 21/09/2026

   O cartão "Sua próxima escala" tem um distintivo com mês e dia da semana, e
   uma linha com a data por extenso e a hora. Os dois liam só
   `ehSabado(data)`, do jeito que `diaLongo` lia antes da 71: tudo que não é
   sábado era "dom", com a hora do domingo.

   Medido em 21/09, com o mesmo evento da 71 — Mídia, quarta 07/10, início
   19:30 — o cartão dizia:

       out · dom
       Ensaio Geral · quarta, 7 de outubro, 10h

   e duas linhas abaixo o arquivo `.ics` que a pessoa salva no calendário
   dizia 19:30, porque o `.ics` já lia `proxima.inicio`. A mesma tela
   afirmando duas horas diferentes para o mesmo compromisso.

   `eu_dados` passou a trazer `evento` e `inicio` na 71; só o consumidor do
   `.ics` tinha sido atualizado. */
/* o nome é `distintivoDoDia` e não `rotuloCurto` porque `rotuloCurto` já
   existe neste arquivo, com outra regra (a do `tipoDoDia`). Duas funções
   com o mesmo nome curto num arquivo só é como se escolhe a errada. */
export const distintivoDoDia = (s: string, evento?: string | null) => {
  const mes = MESES[+s.slice(5, 7) - 1].slice(0, 3);
  const dt = noMeioDia(s);
  /* com evento, o dia da semana de verdade, abreviado em três letras como o
     resto do distintivo. Sem evento, o culto: sábado é o Follow. */
  const dia = evento ? DIAS_DA_SEMANA[dt.getUTCDay()].slice(0, 3)
            : ehSabadoDeCulto(s) ? 'sáb' : 'dom';
  return `${mes} · ${dia}`;
};
/* a hora que a tela ESCREVE, e a mesma que vai para o `.ics`.
   `inicio` vem do banco como 'HH:MM:SS'; a tela mostra 'HH:MM' e tira o ':00'
   redondo, porque "19h" é como a igreja fala. */
export const horaDoDia = (
  inicio: string | null | undefined, evento: string | null | undefined,
  data: string, cultoHora: string, followHora?: string | null,
): string | null => {
  if (evento) {
    if (!inicio) return null;
    const [h, m] = inicio.split(':');
    return m === '00' ? `${+h}h` : `${+h}h${m}`;
  }
  return ehSabadoDeCulto(data) ? (followHora ?? null) : cultoHora;
};

export function agruparQuemServe(linhas: ServeCom[]): ServeComAgrupado[] {
  const mapa = new Map<string, ServeComAgrupado>();
  for (const j of linhas) {
    const chave = `${j.eu ? '1' : '0'}\u0000${j.nome}`;
    const atual = mapa.get(chave);
    if (!atual) {
      mapa.set(chave, { nome: j.nome, funcoes: [j.funcao], eu: j.eu, status: j.status });
      continue;
    }
    if (!atual.funcoes.includes(j.funcao)) atual.funcoes.push(j.funcao);
    if (pesoDe(j.status) < pesoDe(atual.status)) atual.status = j.status;
  }
  return [...mapa.values()];
}

/* =============================================================================
   O QUE O ROBÔ DAS 3H PODE FAZER SOZINHO

   19/09/2026. Esta decisão morava dentro de dois `if` no meio do laço de
   `app/api/cron/route.ts`, escrita como regra de produto. Ela é isso, mas é
   também a coisa que segura uma divergência de gravação:

     · a tela grava pela DIFERENÇA (`salvarDia` → `planoDoDia`): toca só no
       que mudou, porque regravar linha que não mudou fazia o gatilho recusar
       quem avisou "não posso" depois de escalado;
     · o robô grava pela RPC `salvar_dia`, que APAGA a escala da equipe no
       domingo inteiro e regrava.

   Os dois dão o mesmo resultado enquanto — e SOMENTE enquanto — o robô só
   grava em mês onde não há nada. É por isso que a regra saiu de dentro do
   `if` e virou função: aqui ela tem nome, tem motivo escrito e tem teste.

   Três casos, e o do meio é o que faltava quando o mês ficou pela metade e
   rodar de novo não consertava:
     · nenhum dia montado → 'monta'
     · todos montados     → 'ja-tem'   (não toca)
     · alguns montados    → 'parcial'  (não monta, mas AVISA — completar por
       conta própria re-sortearia o que o líder pôs à mão, porque `gerarDia`
       só respeita o que está travado ou confirmado)

   ⚠️  SE UM DIA 'parcial' PASSAR A MONTAR, a gravação do robô tem que virar
   `salvarDia` ANTES — senão o robô apaga o trabalho manual do líder por cima
   do ombro dele.

   82 · "às 3h da manhã, sem ninguém olhando" saiu daqui, e o motivo é o
   assunto inteiro da migração 66: `vercel.json` agenda `0 12 * * *`, ou seja
   MEIO-DIA UTC — 9h da manhã no Rio. O robô roda na hora em que o líder
   também está no app, e era exatamente esse erro de leitura que fazia a
   gravação por cima parecer inofensiva. */
export type DecisaoDoRobo = 'monta' | 'ja-tem' | 'parcial';
export function decisaoDoRobo(diasMontados: number, diasNoMes: number): DecisaoDoRobo {
  if (diasNoMes <= 0) return 'ja-tem';          // mês sem culto: nada a fazer
  if (diasMontados <= 0) return 'monta';
  if (diasMontados >= diasNoMes) return 'ja-tem';
  return 'parcial';
}

/* A COBRANÇA DE QUINTA ENCONTROU UM DIA SEM NADA DESTA EQUIPE: AVISA OU CALA?
   21/09/2026, auditoria do robô.

   `app/api/cron/route.ts` tinha um `if (!dia) continue` e nada mais, com um
   motivo legítimo escrito acima dele: dia que OUTRO ministério montou (um
   evento do Connect, digamos) não é problema do Louvor, e cobrar seria ruído.

   Só que `montarEstado` (lib/ponte.ts) também não materializa um domingo
   REGULAR quando a equipe não tem nada nele — e essa é uma decisão de TELA,
   escrita lá com todas as letras ("materializar um domingo só porque outro
   ministério montou nele fazia o app mostrar 7 funções sem ninguém e sumir
   com o botão de montar o mês"). O cron herdou a decisão como SILÊNCIO.

   O efeito, medido: um domingo em que o robô do dia 26 falhou ao gravar não
   aparecia em lugar nenhum da cobrança de quinta. A cobrança existe para
   ninguém descobrir o furo no sábado de manhã, e ela era muda exatamente
   sobre "ninguém escalado", que é o furo inteiro.

   Os dois casos são diferentes e a diferença cabe numa pergunta: o dia é um
   culto REGULAR (domingo ou Follow, pelo mesmo calendário que `diasDoMes`
   usa) ou está na lista só por ser evento de algum ministério? Regular sem
   nada é alarme; evento alheio é silêncio.

   `temTime` repete a condição que o bloco do dia 26 já usa para pular equipe
   sem gente ou sem função ativa: quem não tem time não tem o que montar, e
   cobrar isso toda quinta é o jeito mais rápido de ensinar alguém a ignorar
   o e-mail do robô.

   Esta regra sai de dentro do `if` pelo mesmo motivo que `decisaoDoRobo`
   saiu: aqui ela tem nome, motivo escrito e teste.

   ========================================================= 82 =============
   E `temTime` OLHAVA O MINISTÉRIO INTEIRO, NÃO O DIA.

   A chamada no cron era `!!funcoesAtivas(S).length` — TODOS os postos ativos
   do ministério, de qualquer tipo de culto. Mas `funcoes.tipos` existe
   justamente para dizer em qual culto recorrente cada posto existe, e
   `funcoesDoDia` é quem lê isso. Um ministério pode ter dezoito postos
   ativos e NENHUM no sábado de Follow.

   MEDIDO em 21/09, no banco que o repositório constrói:

       ministério    postos ativos   postos no Follow
       GUIA Kids           9                0
       Connect            18                0
       Livraria            2                0

   Esses três não servem no Follow, e isso é o produto, não um furo. Com o
   `temTime` velho, toda quinta-feira o sábado de Follow entra na janela de 4
   dias e cada um deles recebe "NINGUÉM ESTÁ ESCALADO neste culto. Abra o app
   e monte a escala deste dia." Toda semana. Para um dia em que eles não
   servem.

   E pior: essa linha ia para `falhas`, e `falhas.length` é o que faz a rota
   devolver HTTP 500. O robô ficaria VERMELHO toda quinta, para sempre, por
   um estado perfeitamente normal — que é exatamente o que o comentário no
   fim de `app/api/cron/route.ts` diz para não fazer ("um cron que fica
   vermelho todo dia por estado normal é um cron que ninguém olha mais em
   duas semanas").

   Hoje só o Louvor tem voluntário ativo, então o alarme ainda não dispara.
   A 58 existe para membro novo nascer em produção: no dia em que o Connect
   ganhar um voluntário ativo, dispara.

   O parâmetro passa a ser `temPostosNesteDia`, e o nome é a correção: quem
   chamar isto tem que ter olhado para o DIA. */
export function avisarDiaSemNinguem(regular: boolean, temPostosNesteDia: boolean): boolean {
  return regular && temPostosNesteDia;
}

/* ===========================================================================
   O QUE A COBRANÇA DE QUINTA PRECISA DIZER SOBRE UM DIA — 21/09/2026.

   A cobrança lia só isto:

       const pend = Object.entries(dia.slots)
         .filter(([, sl]) => sl?.vid && (sl.status || 'pendente') === 'pendente');
       const vagas = vagasDe(S, data);

   E `vagasDe` é `funcoesDoDia(...).filter(f => !slots[f.nome]?.vid)`: posto
   SEM NINGUÉM. Então um posto cujo ocupante apertou "não posso" cai no vão
   entre as duas: tem `vid` (não é vaga) e não está `pendente` (não é
   pendência).

   É INVISÍVEL. E é o pior estado dos três, porque os outros dois ainda podem
   se resolver sozinhos — o pendente confirma, a vaga é preenchida pelo robô
   do dia 26 — enquanto este já foi respondido: a pessoa avisou que não vem,
   o posto está ocupado por ela, e ninguém está sendo procurado.

   `furou` é o mesmo buraco com um dia a mais de estrago: quem furou o
   domingo passado continua escalado no próximo enquanto ninguém mexer.

   Os três estados precisam de mensagens DIFERENTES, e é por isso que esta
   função devolve três listas em vez de uma soma:

     · `pendentes` → cobrança à PESSOA ("confirma?"), com link de WhatsApp;
     · `vagou`     → recado ao LÍDER ("troque"), porque não há o que cobrar
                     de quem já respondeu que não vem;
     · `vagas`     → recado ao LÍDER ("resolva no app").
   =========================================================================== */
export type CobrancaDoDia = {
  pendentes: { funcao: string; vid: string }[];
  vagou: { funcao: string; vid: string; status: Status }[];
  vagas: string[];
};
export function cobrarDoDia(S: Estado, data: string): CobrancaDoDia {
  const slots = S.escalas[data]?.slots || {};
  const pendentes: CobrancaDoDia['pendentes'] = [];
  const vagou: CobrancaDoDia['vagou'] = [];
  /* Um slot gravado numa função que não existe mais NESTE DIA (o líder mudou
     `tipos` depois de montar) não vira cobrança: o caminho dele é a tela, não
     o e-mail.

     ======================================================= 82b =============
     MAS "NÃO EXISTE NESTE DIA" NÃO É "FOI OCULTADO DA ESCALA".

     A primeira versão usava só `funcoesDoDia`, que passa por `funcoesAtivas`
     e filtra `ativa`. Com isso, um posto que o líder OCULTOU depois de montar
     o mês levava junto a pendência de quem estava escalado nele. Medido:

       posto desativado com alguém pendente ..... {pendentes:[], vagou:[], vagas:[]}
       a conta velha (todo slot com vid) ........ ['PROJEÇÃO']

     E com as três listas vazias o cron cai em `ok: true` e o domingo é
     reportado como resolvido. Antes desta rodada, aquela pessoa era cobrada.

     Não é hipótese: `app/ajustes/page.tsx` tem um botão de um toque,
     "Ocultar da escala", e `lerFuncoes` não filtra `ativa`, então a
     escalação continua existindo no estado.

     Ocultar um posto é dizer "não monte mais este daqui", e não "esqueça
     quem já está escalado nele". Quem já está escalado ou vai servir, e
     precisa confirmar, ou vai ser tirado por alguém — as duas coisas passam
     por ALGUÉM SABER. Então a lista de postos cobráveis é a do dia MAIS os
     inativos que já têm gente. `vagas` continua saindo de `vagasDe`, que usa
     só os ativos: posto oculto e VAZIO não é vaga a preencher, e aí o filtro
     está certo. */
  const doDia = new Set(funcoesDoDia(S, data).map(f => f.nome));
  for (const f of S.funcoes) {
    if (f.ativa === false && slots[f.nome]?.vid) doDia.add(f.nome);
  }
  for (const [funcao, sl] of Object.entries(slots)) {
    if (!sl?.vid || !doDia.has(funcao)) continue;
    const st = (sl.status || 'pendente') as Status;
    if (st === 'pendente') pendentes.push({ funcao, vid: sl.vid });
    else if (st === 'recusado' || st === 'furou') vagou.push({ funcao, vid: sl.vid, status: st });
  }
  const porNomeDoPosto = (a: { funcao: string }, b: { funcao: string }) =>
    a.funcao < b.funcao ? -1 : a.funcao > b.funcao ? 1 : 0;
  return {
    pendentes: pendentes.sort(porNomeDoPosto),
    vagou: vagou.sort(porNomeDoPosto),
    vagas: vagasDe(S, data),
  };
}

/* O BANCO ESTÁ ATRÁS DO QUE ESTE CÓDIGO PRECISA? 21/09/2026.

   `schema_versao` existe desde a 55 e, até hoje, só as MIGRAÇÕES a liam, uma
   à outra: nenhuma linha de `app/` ou `lib/` consultava a régua. Só que
   `PUBLICAR.md` diz que os dois atos são separados — o `vercel --prod` é meu,
   o `psql` é do Arthur — e entre um e outro o robô roda com o código novo
   sobre o banco velho.

   Medido: código de hoje sobre banco na 60 (`salvar_dia` ainda na versão da
   54) criou um culto fantasma numa quinta de evento, gravou dez pessoas nele,
   deixou o evento vazio e respondeu HTTP 200 com zero falhas.

   Banco À FRENTE do código não é erro: aplicar a migração antes do deploy é a
   ordem recomendada. Por isso `>=` e não `=`. E `noBanco` nulo ou zero conta
   como atrasado: banco sem régua nenhuma é banco de antes da 55, e o robô de
   hoje não tem o que fazer lá. */
export function bancoAtrasado(noBanco: number | null | undefined, minimo: number): boolean {
  return (noBanco ?? 0) < minimo;
}

export function domingosDoMes(ano: number, mes: number): string[] {
  const out: string[] = [];
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  for (let d = 1; d <= ultimo; d++) {
    if (new Date(Date.UTC(ano, mes - 1, d)).getUTCDay() === 0) out.push(isoDe(ano, mes, d));
  }
  return out;
}

/* O CALENDÁRIO DO BANCO E O DAQUI VOLTARAM A CONCORDAR (30/09/2026).
   A coluna gerada `cultos.tipo` sempre disse "sábado é Follow", sem exceção;
   quem tirava o primeiro sábado eram `sabadosDoFollow`, `cultosAte`,
   `culto_guarda`, `criar_evento` e `eu_proximos_domingos`. Com o Follow em
   todo sábado, a exceção saiu de todos eles (aqui e na migração 98). */
/* TODO SÁBADO É FOLLOW DESDE OUTUBRO DE 2026 (Arthur, 30/09/2026: "culto
   follow terá agora todos os sabados do mes, as 19h"). Até aqui o primeiro
   sábado do mês ficava de fora, aqui, em `cultosAte`, em `lib/semana.ts` e,
   no banco, em `eu_proximos_domingos`, `culto_guarda` e `criar_evento`. Os
   três do banco mudam juntos na migração 98. */
export function sabadosDoFollow(ano: number, mes: number): string[] {
  const out: string[] = [];
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  for (let d = 1; d <= ultimo; d++) {
    if (new Date(Date.UTC(ano, mes - 1, d)).getUTCDay() === 6) out.push(isoDe(ano, mes, d));
  }
  return out;
}

/* O tipo sai do dia da semana: sábado é Follow, o resto é domingo. */
export const tipoDoDia = (data: string): TipoCulto =>
  new Date(t(data)).getUTCDay() === 6 ? 'follow' : 'domingo';

/* Como o culto é chamado nas mensagens e na tela. Uma função só, para não
   sobrar "domingo" escrito na mão em canto nenhum. */
export const tituloDoCulto = (data: string, evento?: string) =>
  evento ? `Escala do ${evento}`
    : tipoDoDia(data) === 'follow' ? 'Escala do Follow, sábado' : 'Escala de domingo';
export const nomeDoCulto = (data: string) =>
  tipoDoDia(data) === 'follow' ? 'o Follow de sábado' : 'o domingo';
export const rotuloCurto = (data: string) =>
  tipoDoDia(data) === 'follow' ? `sáb ${fmtDia(data)}` : fmtDia(data);

/* Todos os cultos do mês, domingos e Follows, em ordem de data. */
export function cultosDoMes(ano: number, mes: number): string[] {
  return [...domingosDoMes(ano, mes), ...sabadosDoFollow(ano, mes)].sort();
}

/* =============================================================================
   QUEM ESTÁ CARREGANDO O MÊS

   O produto inteiro olha um culto por vez. `resumoDia` responde "este domingo
   está de pé?", `problemas` responde "alguém está em dois postos hoje?", e a
   /escala empilha essas respostas. Nenhuma delas soma o mês, e é aí que mora
   a pergunta que o líder não consegue fazer: quem está indo em TODOS, e quem
   não vai servir nenhuma vez.

   O motor já equilibra carga ao sortear — `candidatos` ordena por `cargaJanela`
   antes de escolher. Mas o resultado desse equilíbrio nunca aparece em lugar
   nenhum: `carga` só é lida dentro do texto de um `<option>`, no momento da
   troca manual. Ou seja, o líder confia num equilíbrio que ele não pode
   conferir, e quando o sorteio é desfeito na mão — que é o caso comum, porque
   travar e trocar existem — ninguém percebe que a Amanda ficou com cinco e o
   João com zero.

   Conta DIAS distintos, não postos: quem faz FOTO e EDIÇÃO no mesmo domingo
   foi à igreja uma vez. É a mesma regra que `cargaJanela` usa (ver a nota em
   "carga e teto contam DOMINGOS distintos"), e divergir dela aqui faria a tela
   contradizer o sorteio.

   `montados` existe porque comparar contra o mês inteiro mente num mês pela
   metade: com dois de seis cultos montados, quem está nos dois estaria "em
   todos" e a tela gritaria um alarme falso.
============================================================================= */
export function cargaDoMes(S: Estado, ano: number, mes: number) {
  /* evento conta como serviço: quem ficou no GUIA Empreendedor foi à igreja
     naquele dia, e a conta de carga do mês tem que enxergar isso — senão o
     sorteio do domingo seguinte acha que a pessoa está descansada */
  const dias = diasDoMes(S, ano, mes);
  const conta = new Map<string, { dias: Set<string>; funcoes: Set<string> }>();
  for (const d of dias) {
    for (const [fn, sl] of Object.entries(S.escalas[d]?.slots || {})) {
      if (!sl?.vid) continue;
      const at = conta.get(sl.vid) || { dias: new Set<string>(), funcoes: new Set<string>() };
      at.dias.add(d); at.funcoes.add(fn);
      conta.set(sl.vid, at);
    }
  }
  const pessoas = S.voluntarios.filter(v => v.ativo).map(v => {
    const c = conta.get(v.id);
    return {
      id: v.id, nome: v.nome, n: c ? c.dias.size : 0,
      dias: c ? [...c.dias].sort() : [],
      funcoes: c ? [...c.funcoes].sort() : [],
      limite: v.limiteMes ?? S.config.limitePadrao,
    };
  }).sort((a, b) => b.n - a.n || porNome(a, b));
  const montados = dias.filter(d => Object.values(S.escalas[d]?.slots || {}).some(s => s?.vid));
  return {
    dias, montados, pessoas,
    escalados: pessoas.filter(p => p.n > 0),
    zerados: pessoas.filter(p => p.n === 0),
    /* "em todos" só é um fato quando há mais de um culto montado para estar */
    emTodos: montados.length > 1 ? pessoas.filter(p => p.n === montados.length) : [],
    /* sem a guarda `p.limite > 0`: ela existia para tratar zero como "sem
       teto", e zero é teto. Agora `p.limite` já vem de `?? limitePadrao`. */
    acimaDoLimite: pessoas.filter(p => p.n > p.limite),
  };
}

/* As áreas que este dia precisa: os postos ativos que valem no tipo do dia
   (`funcoes.tipos`). Desde a 99 (Arthur, 01/10/2026: "no follow precisa ter
   as mesmas posições de que no culto de domingo"), Mídia e Louvor têm no
   Follow os mesmos postos do domingo; Connect, GUIA Kids e Livraria não
   servem no Follow e não têm posto nele. Escalar num sábado um posto que só
   vale no domingo seria criar vaga que não existe.

   19/11/2026: e, no sábado do Follow, o FORMATO do dia (ver "O SÁBADO
   PEQUENO", logo abaixo). No sábado pequeno, só os postos da escala pequena. */
export function funcoesDoDia(S: Estado, data: string) {
  const doTipo = funcoesDoTipo(S, data);
  const lista = postosDoSabadoPequeno(S, data, doTipo);
  return lista ? doTipo.filter(f => naLista(lista, f)) : doTipo;
}

/* Os postos do TIPO do dia, sem olhar o formato do sábado: o que era
   `funcoesDoDia` até 19/11/2026, palavra por palavra. */
function funcoesDoTipo(S: Estado, data: string) {
  /* EVENTO ESPORÁDICO: valem TODOS os postos ativos do ministério.

     `funcoes.tipos` responde "em qual culto RECORRENTE este posto existe" —
     na Mídia, todo posto no domingo e no Follow (99); no Kids, só no domingo. Evento não é
     recorrente: ele já diz de quem é (`cultos.equipe_id`), e quem é dono leva
     os postos todos.

     A alternativa seria marcar posto por posto a cada evento — que é
     exatamente o trabalho manual no grupo dos coordenadores que este recurso
     existe para acabar. Se um dia um evento precisar de menos postos, o
     caminho é o líder tirar da escala depois de montada, que é o mesmo
     caminho de qualquer outro dia. */
  if (S.escalas[data]?.evento) return funcoesAtivas(S);
  const tipo = tipoDoDia(data);
  return funcoesAtivas(S).filter(f => !f.tipos?.length || f.tipos.includes(tipo));
}

/* =============================================================================
   O SÁBADO PEQUENO — 19/11/2026.

   O pedido do Arthur, depois do Follow de 21/11 (a escala completa saiu nos
   oito grupos, e o culto só precisava de foto e filmagem): "tire a
   configuracao do sistema pra sabado opcao de liberar compelto e opcao de
   follow somente com foto e filmagem", "pra qdo for culto grande ter escala
   completa mas qdo for culto pequeno usar outra escala".

   Cada sábado do Follow tem um de dois formatos: a ESCALA COMPLETA (todos os
   postos do Follow, como sempre) ou a PEQUENA (só os postos que o ministério
   marcou nos Ajustes; na Mídia, FOTO, FILMAGEM e FILMAGEM 2). O líder escolhe
   no cartão do sábado, na Escala. O sábado que ninguém escolheu segue o
   padrão do ministério (na Mídia, o pequeno, escolha do Arthur), mas só de
   `desde` em diante, e o sábado que já tinha gente quando o recurso foi
   ligado (ou quando os Ajustes mudaram) fica como estava: "o sábado que já
   está montado não muda sozinho".

   NO SÁBADO PEQUENO os outros postos não existem: não entram no sorteio, na
   conta de vagas, na cobrança nem na mensagem, porque todo caminho passa por
   `funcoesDoDia`. O grupo do WhatsApp que não tem posto nele recebe UMA LINHA
   escrita ("não vamos precisar de PROJEÇÃO"), e não uma escala com "não
   precisa" em cada posto, que foi o que confundiu no dia 21 (Arthur: "fica
   confuso assim, vc tem que escrever mesmo po").

   ONDE MORA: em `config.dados`, que já é JSON; sem coluna nem migração. A
   escolha de cada sábado guarda os próprios postos (`dias[data] = [...]`):
   mudar a lista dos Ajustes depois não mexe num sábado já montado e mandado.

   O QUE NÃO MUDA: domingo, evento, sábado completo e o ministério que não
   liga o recurso. A mensagem e a assinatura deles saem idênticas, byte a
   byte (scripts/sabado-pequeno.test.mjs). O robô guarda a assinatura de
   cada envio e manda de novo o que mudou (ver lib/robo-grupos.ts).
   ============================================================================= */
export type FormatoDoSabado = 'completo' | 'pequeno';
export type SabadoPequeno = {
  /* os postos da escala pequena: id da função, ou o nome (harness e linha
     antiga), como em `GrupoZap.funcoes` */
  postos: string[];
  /* como fica o sábado que ninguém escolheu, de `desde` em diante */
  padrao: FormatoDoSabado;
  /* AAAA-MM-DD: o dia em que o recurso foi ligado */
  desde: string;
  /* a escolha de cada sábado: 'completo', ou os postos da escala pequena dele */
  dias?: Record<string, 'completo' | string[]>;
};

/** A configuração do sábado pequeno, se o que veio do banco tem a forma de uma. */
export function sabadoPequenoDe(S: Estado): SabadoPequeno | null {
  const sp = S.config?.sabadoPequeno as any;
  if (!sp || typeof sp !== 'object' || !Array.isArray(sp.postos)) return null;
  return sp as SabadoPequeno;
}
const naLista = (lista: string[], f: Funcao) => lista.includes(f.id || f.nome) || lista.includes(f.nome);
const soTextos = (l: unknown): string[] =>
  Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string' && !!x) : [];
const temDono = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Os postos da escala pequena NESTE sábado; null quando o dia tem a escala
    completa (domingo, evento, sábado completo, recurso desligado). */
export function postosDoSabadoPequeno(S: Estado, data: string, doTipo?: Funcao[]): string[] | null {
  if (tipoDoDia(data) !== 'follow' || S.escalas[data]?.evento) return null;
  const sp = sabadoPequenoDe(S);
  if (!sp) return null;
  const dias = sp.dias && typeof sp.dias === 'object' ? sp.dias : {};
  const escolha = temDono(dias, data) ? dias[data] : undefined;
  let lista: string[];
  if (Array.isArray(escolha)) lista = soTextos(escolha);
  else if (escolha === 'completo') return null;
  else if (sp.padrao === 'pequeno' && typeof sp.desde === 'string' && data >= sp.desde) lista = soTextos(sp.postos);
  else return null;
  /* nenhum posto do dia na lista (a função saiu ou foi desativada): o
     sábado ficaria sem posto nenhum, em silêncio. Volta a ser completo. */
  const fs = doTipo || funcoesDoTipo(S, data);
  return lista.length && fs.some(f => naLista(lista, f)) ? lista : null;
}
export const formatoDoDia = (S: Estado, data: string): FormatoDoSabado =>
  postosDoSabadoPequeno(S, data) ? 'pequeno' : 'completo';

/** Os postos do Follow que o sábado pequeno deixou de fora (só os do grupo,
    quando ele vem). Vazio em todo dia de escala completa. */
export function foraDoSabadoPequeno(S: Estado, data: string, grupo?: GrupoZap): Funcao[] {
  const doTipo = funcoesDoTipo(S, data);
  const lista = postosDoSabadoPequeno(S, data, doTipo);
  if (!lista) return [];
  return doTipo.filter(f => !naLista(lista, f) && (!grupo || funcaoNoGrupo(grupo, f)));
}

/** "A, B e C" */
export function juntarComE(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}
/** Como a escala pequena é chamada: "foto e filmagem" (os nomes dos postos,
    em minúscula, sem o número do fim e sem repetir: FILMAGEM e FILMAGEM 2
    são "filmagem"), na ordem dos postos. */
export function rotuloDoSabadoPequeno(S: Estado, lista: string[]): string {
  const nomes: string[] = [];
  for (const f of funcoesAtivas(S)) {
    if (!naLista(lista, f)) continue;
    const base = f.nome.replace(/\s+\d+$/, '').trim().toLocaleLowerCase('pt-BR');
    if (base && !nomes.includes(base)) nomes.push(base);
  }
  return juntarComE(nomes);
}

/** A linha do grupo que não tem posto no sábado pequeno: uma frase, e não
    uma escala com "não precisa" em cada posto. '' quando o grupo serve. */
export function msgSemPostoNoSabado(S: Estado, data: string, grupo: GrupoZap, agora?: Date): string {
  const lista = postosDoSabadoPequeno(S, data);
  const fora = foraDoSabadoPequeno(S, data, grupo);
  if (!lista || !fora.length || funcoesDoDia(S, data).some(f => funcaoNoGrupo(grupo, f))) return '';
  const frase = `Neste sábado (${fmtDia(data)}) o Follow vai ter só ${rotuloDoSabadoPequeno(S, lista)}: `
    + `não vamos precisar de ${juntarComE(fora.map(f => f.nome))}.`;
  const saud = saudacaoNaHora(S.config.saudacao, agora).trim();
  return saud ? `${saud}${/[!?.,:;]$/.test(saud) ? '' : '!'} ${frase}` : frase;
}

/* os sábados de `hoje` em diante que já têm gente: os que "já estão montados" */
function sabadosMontados(S: Estado, hoje: string): string[] {
  return Object.keys(S.escalas)
    .filter(d => d >= hoje && tipoDoDia(d) === 'follow' && !S.escalas[d]?.evento && diaTemGente(S, d))
    .sort();
}

/** A configuração nova do sábado pequeno, pelos Ajustes (null desliga).
    Antes de mudar, cada sábado montado de hoje em diante que ainda não
    tinha escolha própria ganha a que ele tem agora: ligar o recurso, trocar
    o padrão ou a lista de postos não mexe num sábado que já tem gente. */
export function novoSabadoPequeno(S: Estado,
  mudanca: { postos?: string[]; padrao?: FormatoDoSabado } | null, hoje: string): SabadoPequeno | null {
  if (!mudanca) return null;
  const atual = sabadoPequenoDe(S);
  const dias: Record<string, 'completo' | string[]> = { ...(atual?.dias && typeof atual.dias === 'object' ? atual.dias : {}) };
  for (const d of sabadosMontados(S, hoje)) {
    if (temDono(dias, d)) continue;
    const lista = postosDoSabadoPequeno(S, d);
    dias[d] = lista ? [...lista] : 'completo';
  }
  const padrao = mudanca.padrao ?? atual?.padrao;
  return {
    postos: soTextos(mudanca.postos ?? atual?.postos),
    padrao: padrao === 'completo' ? 'completo' : 'pequeno',
    desde: atual && typeof atual.desde === 'string' ? atual.desde : hoje,
    dias,
  };
}

/** A configuração com a escolha de UM sábado (o cartão do dia, na Escala).
    O sábado pequeno guarda a lista de agora. */
export function comFormatoDoSabado(sp: SabadoPequeno, data: string, formato: FormatoDoSabado): SabadoPequeno {
  const dias = sp.dias && typeof sp.dias === 'object' ? sp.dias : {};
  return { ...sp, dias: { ...dias, [data]: formato === 'pequeno' ? soTextos(sp.postos) : 'completo' } };
}

/** Quem sai da escala se este sábado passar a ter só os postos de `lista`:
    gente da lista do ministério nos outros postos do Follow. */
export function quemSaiNoPequeno(S: Estado, data: string, lista: string[]): { funcao: string; vid: string; status: Status }[] {
  const dia = S.escalas[data];
  if (!dia) return [];
  const out: { funcao: string; vid: string; status: Status }[] = [];
  for (const f of funcoesDoTipo(S, data)) {
    if (naLista(lista, f)) continue;
    const sl = dia.slots?.[f.nome];
    if (sl?.vid) out.push({ funcao: f.nome, vid: sl.vid, status: (sl.status || 'pendente') as Status });
  }
  return out;
}

/* OS DIAS DO MÊS QUE ESTE MINISTÉRIO PRECISA MONTAR.

   `cultosDoMes` é aritmética pura: domingos mais os sábados de Follow. Ela
   continua existindo e continua pura, porque o texto das mensagens e a
   `lib/demo.ts` dependem disso.

   Mas a lista de TRABALHO não é mais só aritmética: desde a 54 existem
   eventos esporádicos, que vêm do banco e caem em qualquer dia da semana.
   Quem monta escala tem que ver os dois, em ordem.

   A união é feita sobre `S.escalas` porque `ponte.ts` materializa os dias de
   evento DESTE ministério ao montar o Estado — e só os deste, para o Louvor
   não abrir a escala e ver um dia do Connect. */
export function diasDoMes(S: Estado, ano: number, mes: number): string[] {
  const pre = `${ano}-${d2(mes)}`;
  const eventos = Object.keys(S.escalas).filter(d => d.startsWith(pre) && S.escalas[d]?.evento);
  return [...new Set([...cultosDoMes(ano, mes), ...eventos])].sort();
}

/* Cultos de hoje até daqui a n dias. A cobrança de quinta precisa pegar o
   Follow de sábado E o domingo: mirando só no domingo, o sábado ficava sem
   cobrança nenhuma e o líder só descobria o furo na hora. */
export function cultosAte(ref: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i <= n; i++) {
    const d = addDias(ref, i);
    const dow = new Date(t(d)).getUTCDay();
    if (dow === 0 || dow === 6) out.push(d);      // todo sábado é Follow (98)
  }
  return out;
}

export function proximoDomingo(ref = hojeISO()): string {
  let d = ref;
  for (let i = 0; i < 8; i++) {
    if (new Date(t(d)).getUTCDay() === 0) return d;
    d = addDias(d, 1);
  }
  return ref;
}

/* ------------------------------------------------------------- consultas --- */
export const vol = (S: Estado, id: string | null) => S.voluntarios.find(v => v.id === id) || null;
export const nomeDe = (S: Estado, id: string | null) => vol(S, id)?.nome ?? '';
export const metaFuncao = (S: Estado, nome: string) =>
  S.funcoes.find(f => f.nome === nome) || { nome, simultanea: true, ordem: 99, ativa: true };
/* O DESEMPATE POR NOME NÃO É ENFEITE — 20/09/2026.

   `funcoes.ordem` é `int not null default 0` e NÃO tem unique. Empate é
   alcançável pela tela: `app/ajustes/page.tsx` cria posto novo com
   `ordem: S.funcoes.length + 1`, então apagar um posto e criar outro produz
   dois postos com a mesma ordem. A migração 47 também empurrou ordens em
   bloco.

   Com empate e sem desempate, a ordem final era a que o banco devolveu — que
   é ordem de heap e muda sozinha a cada UPDATE. E `gerarDia` usa a POSIÇÃO
   no array para desempatar prioridade entre postos, então "Sortear de novo"
   com os mesmos dados dava escalas diferentes, e qual posto ficava vazio
   dependia de qual linha veio primeiro. Medido: mesma equipe, mesmas pessoas,
   só trocando a ordem física das linhas, a mesma pessoa caiu em PROJEÇÃO numa
   execução e em ILUMINAÇÃO na outra.

   `lerFuncoes` (lib/ponte.ts) pede `.order('ordem').order('nome')` pelo mesmo
   motivo; aqui o desempate é repetido porque o motor também roda sobre estado
   montado à mão, nos testes e no cron. */
export const funcoesAtivas = (S: Estado) =>
  S.funcoes.filter(f => f.ativa !== false)
    .sort((a, b) => a.ordem - b.ordem || (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));

/* A REGRA DO PRÉDIO, EM UM LUGAR SÓ.
   Todo caminho que decide "esta pessoa pode ficar nesta vaga" passa por aqui:
   o sorteio, a lista de nomes que o líder abre, a conta de quantos seguram a
   área e o diagnóstico do painel. Espalhar a comparação por essas quatro
   telas seria a mesma consulta em quatro cópias, que é como a busca da equipe
   divergiu em silêncio antes de virar `linhasDaEquipe`.

   Quem não tem sexo informado fica de fora do posto com exigência, de
   propósito. O banco recusa de qualquer jeito (gatilho da migração 48), e
   vaga vazia com motivo na tela é melhor que erro na hora de salvar. */
export function podeNoPosto(S: Estado, v: Voluntario, funcao: string): boolean {
  const exige = metaFuncao(S, funcao).exigeSexo;
  return !exige || v.sexo === exige;
}

/* Por que esta pessoa não pode, em uma frase para a tela. '' = pode. */
export function porqueNaoPode(S: Estado, v: Voluntario, funcao: string): string {
  const exige = metaFuncao(S, funcao).exigeSexo;
  if (!exige || v.sexo === exige) return '';
  const rot = SEXOS.find(s => s.v === exige)!;
  return v.sexo
    ? `${funcao} é um posto de ${rot.plural}.`
    : `Falta dizer se ${v.nome.split(' ')[0]} é homem ou mulher, e ${funcao} é um posto de ${rot.plural}.`;
}

export function escalacoesDe(S: Estado, vid: string) {
  const out: { data: string; funcao: string; status: Status }[] = [];
  for (const [data, dia] of Object.entries(S.escalas)) {
    for (const [fn, slot] of Object.entries(dia.slots || {})) {
      if (slot?.vid === vid) out.push({ data, funcao: fn, status: slot.status || 'pendente' });
    }
  }
  return out.sort((a, b) => (a.data < b.data ? -1 : 1));
}

/* =============================================================================
   19/09/2026 — O CUSTO DE "MONTAR A ESCALA DESTE MÊS" NÃO ESTAVA ONDE EU ACHEI.

   Eu tinha posto um teto de passos no backtracking de `aumentar()` e anotado
   que ele derrubava o mês difícil de 5.591 ms para 711 ms. MEDI DE NOVO, com o
   teto variando de 20 a 200.000 passos, e o tempo e a cobertura não se mexem:
   são os mesmos em todos os valores. O teto nunca chega a pesar, porque o
   conjunto `visto` já limita a busca a (pessoa × dia) uma vez só. O número
   estava errado e a explicação também. Ficam o registro e o método: só vale
   como prova a medição que varia o que se afirma ser a causa.

   O custo real é ESTE PEDAÇO. `escalacoesDe` varre O ESTADO INTEIRO — todos os
   dias carregados, todos os postos de cada dia — e ainda ORDENA, para
   responder sobre UMA pessoa. E ela é chamada três vezes por pessoa dentro de
   `candidatos()` (uma em `cargaJanela`, duas em `diasDesdeUltima`), que por
   sua vez roda duas vezes por posto dentro de `gerarDia`.

   Ou seja, o trabalho cresce com (dias carregados × postos) × (postos ×
   pessoas). Medido, com 6 meses de histórico no Estado — que é o que a carga
   traz de verdade:

       11 postos / 17 pessoas ..........    85 ms
       24 postos / 17 pessoas ...........  565 ms
       40 postos / 25 pessoas ........... 2.968 ms

   E o histórico dobra a conta: os mesmos 40 postos sem histórico levam
   1.459 ms. Num Android mediano, 2.968 ms viram algo entre 12 e 24 segundos de
   tela morta — e a igreja está ANDANDO para lá, porque a migração 47 dividiu
   um posto do Connect em três sem somar uma pessoa.

   A correção abaixo não muda nenhuma resposta: muda o caminho até ela.
     · `diasDesdeUltima` quer a ÚLTIMA data antes da referência. Varrer tudo e
       pegar o fim da lista é o jeito caro de responder isso. Varrendo os dias
       de trás para frente e parando no primeiro achado, o caso comum olha um
       ou dois dias em vez de sessenta.
     · `cargaJanela`, `escalasNoMes` e `furosJanela` querem uma janela. Só os
       dias DA JANELA precisam ser olhados.

   As duas precisam das datas em ordem. Ordenar a cada chamada seria trocar um
   custo por outro, então a lista de dias fica guardada e é refeita quando o
   NÚMERO de dias muda — que é o único jeito de o conjunto mudar aqui: dia é
   criado por `garantirDia` e nunca apagado durante a geração (o que se apaga
   são slots DENTRO do dia). Se um dia algo passar a apagar dia, esta premissa
   cai junto, e é por isso que ela está escrita.
   ============================================================================= */
type ComCache = Estado & { _diasOrd?: string[]; _diasN?: number; _diasSelo?: number };
let SELO = 0;

/* A GUARDA ERA A CONTAGEM DE DIAS, E A CONTAGEM NÃO BASTA — 19/09/2026.

   A versão anterior refazia o cache quando `Object.keys(S.escalas).length`
   mudava, apostando que dia só nasce e nunca morre. O parágrafo acima até
   avisava: "se um dia algo passar a apagar dia, esta premissa cai junto".
   Esse algo já estava no repositório, em app/escala/page.tsx, na rotina que
   restaura o retrato local quando a gravação falha:

       if (!est) for (const [d, dia] of snap) { if (dia) S.escalas[d] = dia;
                                                else delete S.escalas[d]; }

   Apagar um dia e criar outro deixa a CONTAGEM igual, e o cache continua
   servindo a lista velha. Medido:

       escalas: 01/03, 08/03, 15/03  ->  apaga 15/03, cria 25/03  (ainda 3)
       diasDesdeUltima(ref=01/04) devolveu 24   (a resposta certa é 7)
       cargaJanela(ref=01/04, janela=10) devolveu 0   (a certa é 1)

   Nada quebra na hora: só muda quem é sorteado, semanas depois, sem ninguém
   ligar uma coisa à outra. É o defeito mais caro que existe neste motor.

   A GUARDA NOVA É CONTAGEM **MAIS SELO**, e o selo é o que fecha o buraco:
   um número global que sobe toda vez que `garantirDia` CRIA um dia e toda vez
   que alguém avisa, por `esqueceOsDias`, que mexeu em `S.escalas` por fora.
   A troca que enganava a contagem (apaga um, cria outro) mexe no selo pela
   criação, então o cache se refaz.

   E A TENTATIVA QUE EU MEDI E JOGUEI FORA, que é o motivo deste parágrafo:

   A primeira versão desta correção trocava a contagem por uma chave
   `contagem|primeiro|último`, varrendo `S.escalas` a cada chamada. Eu escrevi
   no comentário que ela era "O(1) e mais barata". As duas coisas eram
   falsas, e a medição disse o contrário do que eu tinha afirmado:

       40 postos / 60 pessoas / limite 2   antes 6.222 ms   com a chave 7.754 ms

   Varrer as chaves é O(n) e roda 1,4 milhão de vezes numa geração de mês:
   ficou 25% MAIS LENTO que o `Object.keys().length` que eu estava tentando
   otimizar. Correção de segurança paga com 25% de lentidão continua valendo;
   o que não vale é anunciá-la como ganho. O selo faz o mesmo trabalho em
   tempo constante, e é o que ficou.

   Quem mexe em `S.escalas` fora do motor chama `esqueceOsDias(S)`. */

/** Diz ao motor que o conjunto de dias mudou por fora. O(1) e idempotente. */
export function esqueceOsDias(_S?: Estado) { SELO++; }

function diasEmOrdem(S: Estado): string[] {
  const s = S as ComCache;
  const n = Object.keys(S.escalas).length;
  if (s._diasOrd && s._diasN === n && s._diasSelo === SELO) return s._diasOrd;
  const ord = Object.keys(S.escalas).sort();
  Object.defineProperty(s, '_diasOrd', { value: ord, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(s, '_diasN', { value: n, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(s, '_diasSelo', { value: SELO, writable: true, enumerable: false, configurable: true });
  return ord;
}

/** Dias distintos, dentro de [ini, fim], em que a pessoa aparece. */
function diasComAPessoa(S: Estado, vid: string, ini: string, fim: string, filtro?: (s: any, fn: string) => boolean) {
  let n = 0;
  for (const data of diasEmOrdem(S)) {
    if (data < ini) continue;
    if (data > fim) break;
    const slots = S.escalas[data]?.slots;
    if (!slots) continue;
    for (const fn in slots) {
      const sl = (slots as any)[fn];
      if (sl?.vid !== vid) continue;
      if (filtro && !filtro(sl, fn)) continue;
      n++; break;                       // o dia conta UMA vez
    }
  }
  return n;
}

/* carga e teto contam DOMINGOS distintos: FOTO+EDIÇÃO no mesmo dia vale 1 */
export const cargaJanela = (S: Estado, vid: string, ref: string, dias: number) =>
  diasComAPessoa(S, vid, addDias(ref, -dias), ref);
export const escalasNoMes = (S: Estado, vid: string, ano: number, mes: number) => {
  const pre = `${ano}-${d2(mes)}`;
  return diasComAPessoa(S, vid, pre + '-01', pre + '-31');
};
/* `furou` conta POSTOS, não dias: furar dois postos no mesmo domingo é furar
   duas vezes. Era assim antes e continua sendo — por isso este não usa
   `diasComAPessoa`, que conta dia. */
export const furosJanela = (S: Estado, vid: string, ref: string, dias: number) => {
  const ini = addDias(ref, -dias);
  let n = 0;
  for (const data of diasEmOrdem(S)) {
    if (data < ini) continue;
    if (data > ref) break;
    const slots = S.escalas[data]?.slots || {};
    for (const fn in slots) {
      const sl = (slots as any)[fn];
      if (sl?.vid === vid && sl.status === 'furou') n++;
    }
  }
  return n;
};
export function diasDesdeUltima(S: Estado, vid: string, ref: string, funcao?: string) {
  const dias = diasEmOrdem(S);
  for (let i = dias.length - 1; i >= 0; i--) {
    const data = dias[i];
    if (data >= ref) continue;
    const slots = S.escalas[data]?.slots;
    if (!slots) continue;
    if (funcao) {
      if ((slots as any)[funcao]?.vid === vid) return diffDias(data, ref);
      continue;
    }
    for (const fn in slots) if ((slots as any)[fn]?.vid === vid) return diffDias(data, ref);
  }
  return 9999;
}

export function ocupadoNoDia(S: Estado, data: string, vid: string, funcaoAlvo: string | null) {
  const dia = S.escalas[data];
  if (!dia) return null;
  for (const [fn, slot] of Object.entries(dia.slots || {})) {
    if (fn === funcaoAlvo) continue;
    if (slot?.vid === vid) return fn;
  }
  return null;
}

/* EM QUAL POSTO AO MESMO TEMPO A PESSOA JÁ ESTÁ — 02/10/2026.

   É a pergunta do gatilho `fn_conflito_simultaneo` (101): o alvo é
   simultâneo e a pessoa está em OUTRO posto simultâneo do mesmo culto.
   `ocupadoNoDia` devolve o primeiro posto que achar, simultâneo ou não; a
   tela do líder usava ele para essa pergunta, e quem estava em EDIÇÃO (depois
   do culto) e em CÂMERA 1 aparecia "em EDIÇÃO": a tela deixava passar e o
   banco recusava por causa da CÂMERA 1, com "não consegui salvar". */
export function postoSimultaneoNoDia(S: Estado, data: string, vid: string, alvo: string): string | null {
  if (!metaFuncao(S, alvo).simultanea) return null;
  for (const [fn, slot] of Object.entries(S.escalas[data]?.slots || {})) {
    if (fn === alvo || slot?.vid !== vid) continue;
    if (metaFuncao(S, fn).simultanea) return fn;
  }
  return null;
}

export function garantirDia(S: Estado, data: string): Dia {
  /* CRIAR dia sobe o selo do cache de datas (ver `diasEmOrdem`). Sem isso,
     apagar um dia e criar outro mantém a contagem e a lista em ordem fica
     velha, o que muda quem é sorteado semanas depois sem nada quebrar na
     hora. Uma soma, e só quando o dia realmente nasce. */
  if (!S.escalas[data]) { S.escalas[data] = { slots: {}, plantao: [], obs: '' }; esqueceOsDias(); }
  const d = S.escalas[data];
  d.slots ||= {}; d.plantao ||= []; d.obs ??= '';
  return d;
}

/* ---------------------------------------------------------- elegibilidade --- */

/* NÍVEL DECLARADO x NÍVEL EFETIVO.
   No auto-cadastro a pessoa escolhe o próprio nível, e "titular" quer dizer
   "eu faço isso sozinho, a área fica de pé em mim". Aceitar isso sem conferir
   é deixar a escala inteira apoiada num toque de tela: foi assim que 15 dos 16
   cadastros entraram como titular e só uma pessoa usou "reserva".

   Enquanto ninguém confere, titular vale como RESERVA. A pessoa continua
   entrando na escala normalmente e nada quebra; o que ela não faz é virar o
   primeiro nome da fila nem sustentar a área sozinha. Reserva e treino não
   mudam: só o degrau mais alto precisa de alguém do time chancelando. */
export const confirmada = (v: Voluntario, funcao: string) =>
  v.confirmadas?.[funcao] !== false;

export function nivelEfetivo(v: Voluntario, funcao: string): Nivel | undefined {
  const n = v.funcoes?.[funcao];
  if (!n) return undefined;
  return n === 'titular' && !confirmada(v, funcao) ? 'reserva' : n;
}

/* =============================================================================
   A LIDERANÇA DISTRIBUI OS POSTOS · 13/10/2026

   O pedido do Connect, pelo Arthur: "Hoje cada voluntário escolhe e marca no
   sistema o local onde quer servir, e isso tem nos deixado sem flexibilidade
   para montar a escala, pois alguns setores ficam sem voluntário ou
   entendemos que tal posição necessita de outra pessoa, e não a que se
   inscreveu."

   Até aqui o posto marcado no cadastro era a ÚNICA porta: o sorteio só punha
   em SETOR A quem marcou SETOR A, e a lista do posto na Escala só mostrava
   essas pessoas. Setor que ninguém marcou ficava vazio, e pôr outra pessoa
   pedia ir à aba Time, achar a pessoa e acender o chip dela.

   Com `config.distribuir` ligado (Ajustes > Quem escolhe o posto), o que a
   pessoa marcou vira PREFERÊNCIA:
     · o sorteio roda primeiro como sempre, só com quem marcou; o posto que
       sobrar vazio é completado com quem estiver livre no time
       (`completarDia`). Quem marcou só sai do posto que marcou quando é o
       jeito de preencher mais uma vaga (ver `semTirarNinguem`);
     · a lista do posto na Escala mostra o time inteiro: quem marcou em cima,
       o resto embaixo ("Não marcaram este posto");
     · mudar duas pessoas de posto não pergunta mais se a pessoa "faz" o posto.
   As regras do prédio continuam valendo para todo mundo: o sexo do posto, o
   "não posso", o teto do mês, ninguém em dois postos ao mesmo tempo. E quem
   está como "aprendendo" num posto continua fora do sorteio dele: isso foi a
   liderança que disse.

   POSTO FECHADO (`config.postosFechados`): o que a liderança não quer que o
   sorteio decida, como LÍDER 1 e LÍDER 2 no Connect. Nele o sorteio só põe
   quem a liderança marcou (habilidade conferida: acesa na aba Time ou
   aprovada na conferência). Quem só marcou no cadastro não entra, e o posto
   não é completado com qualquer um: vazio, ele espera a liderança. Na lista
   da Escala a liderança continua podendo escolher qualquer pessoa: fechado
   vale para o sorteio, não para quem lidera.

   Desligado (o padrão), nada muda: `nivelNoSorteio` devolve o `nivelEfetivo`
   de sempre e a segunda passada não roda.
   ============================================================================= */

/** 'livre' = não marcou este posto, mas entra nele porque a liderança distribui */
export type NivelNoSorteio = Nivel | 'livre';

export function postoFechado(S: Estado, funcao: string): boolean {
  if (!S.config.distribuir) return false;
  const lista = S.config.postosFechados;
  if (!Array.isArray(lista) || !lista.length) return false;
  if (lista.includes(funcao)) return true;
  const id = S.funcoes.find(f => f.nome === funcao)?.id;
  return !!id && lista.includes(id);
}

/** O nível com que a pessoa disputa o posto. `aberto` = vale o time inteiro
 *  (a segunda passada do sorteio e a lista que a liderança abre); sem ele,
 *  só quem marcou o posto, como sempre. Fora do modo da liderança, é o
 *  `nivelEfetivo` e nada mais. */
export function nivelNoSorteio(S: Estado, v: Voluntario, funcao: string, aberto = false): NivelNoSorteio | undefined {
  const n = nivelEfetivo(v, funcao);
  if (!S.config.distribuir) return n;
  if (aberto) return n ?? 'livre';
  if (n && postoFechado(S, funcao) && !confirmada(v, funcao)) return undefined;
  return n;
}

/* quem conta como gente do posto nas contas do Time e do Painel: titular,
   reserva ou, no modo da liderança, qualquer um do time (posto aberto) */
const contaNoPosto = (S: Estado, v: Voluntario, funcao: string) =>
  ['titular', 'reserva', 'livre'].includes(nivelNoSorteio(S, v, funcao, !postoFechado(S, funcao)) as string);

export type Candidato = { id: string; nome: string; nivel: NivelNoSorteio; carga: number; paradoGeral: number; paradoFuncao: number };

/* QUEM PODE, SEM PONTUAR NINGUÉM.

   Esta metade saiu de `candidatos` em 19/09/2026 por causa de uma linha em
   `gerarDia` que só queria o TAMANHO da lista:

       .map((f, i) => ({ f, i, n: candidatos(S, f.nome, data, {...}).length }))

   Contar assim custava, para CADA pessoa elegível de CADA posto, uma
   `cargaJanela` e duas `diasDesdeUltima` — as três funções mais caras do
   arquivo — e o resultado ia para o lixo uma linha depois. Aparecia no perfil
   como 9,7% do tempo, com o nome de uma função anônima.

   Filtrar é barato; pontuar e ordenar é que não é. Separar as duas deixa o
   `candidatos` idêntico (ele chama esta e pontua em cima) e dá a `gerarDia`
   uma contagem que custa o que uma contagem deve custar. */
/* `aberto` (13/10/2026): o time inteiro disputa o posto, quem marcou na
   frente. Só tem efeito no modo da liderança; ver `nivelNoSorteio`. */
type OpcoesDoPosto = {
  excluirOcupados?: boolean; incluirTreino?: boolean; ignorarLimite?: boolean;
  fora?: ForaDoDia; incluirQuemNaoPode?: boolean; aberto?: boolean;
};
function elegiveis(S: Estado, funcao: string, data: string, o: OpcoesDoPosto = {}): Voluntario[] {
  const excluirOcupados = o.excluirOcupados !== false;
  const [ano, mes] = data.split('-').map(Number);

  return S.voluntarios.filter(v => {
    if (!v.ativo) return false;
    const nivel = nivelNoSorteio(S, v, funcao, o.aberto);
    if (!nivel) return false;
    if (nivel === 'treino' && !o.incluirTreino) return false;
    /* a regra do prédio vem antes de qualquer outra: não adianta estar livre,
       ter nível e estar em dia com o limite se a pessoa não pode entrar ali.
       Fica acima do `ignorarLimite` de propósito — nenhuma opção desta função
       destrava isso, porque o banco também não destrava. */
    if (!podeNoPosto(S, v, funcao)) return false;
    /* `incluirQuemNaoPode` (02/10/2026) é só da lista que o LÍDER abre: quem
       avisou que não pode no dia aparece no fim, marcado, para o líder que
       falou com a pessoa conseguir escalar mesmo assim (a tela pergunta antes
       e tira o "não posso" daquele dia). O sorteio e a contagem nunca passam
       isto: para eles, "não posso" continua sendo não. */
    if (!o.incluirQuemNaoPode && (v.indisponivel || []).includes(data)) return false;
    if (foraDe(o.fora, data, v.id)) return false;
    if (!o.ignorarLimite) {
      /* `??` e não `||`: zero é um teto ("nenhuma vez este mês"), e com `||`
         ele caía em falsy e virava o padrão da equipe. Medido: pessoa com
         limiteMes 0 e limitePadrao 2 era escalada duas vezes, e o alarme da
         tela não acusava porque ele também tinha a mesma guarda. */
      const limite = v.limiteMes ?? S.config.limitePadrao;
      /* O teto conta DIAS (`escalasNoMes` -> `diasComAPessoa`), e o dia atual
         já entrou nessa conta quando a pessoa está em QUALQUER posto dele. O
         desconto olhava só a mesma vaga, então quem já servia FOTO no dia era
         barrada de EDIÇÃO no mesmo dia — um segundo posto que custa zero dia.
         A vaga ficava aberta à toa, e é exatamente o acúmulo pós-culto que a
         nota de `cargaJanela` descreve como legal. */
      const jaNesteDia = Object.values(S.escalas[data]?.slots || {}).some(s => s?.vid === v.id);
      const desconto = jaNesteDia ? 1 : 0;
      if (escalasNoMes(S, v.id, ano, mes) - desconto >= limite) return false;
    }
    if (excluirOcupados && ocupadoNoDia(S, data, v.id, funcao)) return false;
    return true;
  });
}

/** Quantas pessoas podem, sem pontuar nenhuma. Mesmo filtro de `candidatos`. */
export const quantosPodem = (S: Estado, funcao: string, data: string, o: Omit<OpcoesDoPosto, 'incluirQuemNaoPode'> = {}) =>
  elegiveis(S, funcao, data, o).length;

export function candidatos(S: Estado, funcao: string, data: string, o: OpcoesDoPosto = {}): Candidato[] {
  /* 'livre' por último: quem marcou o posto vem sempre antes de quem não
     marcou, qualquer que seja a carga (13/10/2026) */
  const peso = (n: NivelNoSorteio) => (n === 'titular' ? 0 : n === 'reserva' ? 1 : n === 'treino' ? 2 : 3);
  return elegiveis(S, funcao, data, o)
    .map(v => ({
      id: v.id, nome: v.nome, nivel: nivelNoSorteio(S, v, funcao, o.aberto)!,
      carga: cargaJanela(S, v.id, data, S.config.janelaCarga),
      paradoGeral: diasDesdeUltima(S, v.id, data),
      paradoFuncao: diasDesdeUltima(S, v.id, data, funcao),
    }))
    .sort((a, b) =>
      peso(a.nivel) - peso(b.nivel) ||
      a.carga - b.carga ||
      b.paradoFuncao - a.paradoFuncao ||
      b.paradoGeral - a.paradoGeral ||
      porNome(a, b));
}

/* 108 · posto com alguém de fora da lista ("Guest") não é vaga: o sorteio
   não preenche, o dia não fica vermelho por ele e ninguém é chamado */
export const vagasDe = (S: Estado, data: string) =>
  funcoesDoDia(S, data).filter(f => !S.escalas[data]?.slots?.[f.nome]?.vid && !convidadoNoPosto(S, data, f.nome)).map(f => f.nome);

/* Plantão só recebe quem é CURINGA: cobre 2+ funções sem depender de treino
   (titular ou reserva). Alguém que só sabe uma coisa não serve de plantão —
   se o furo for em outra função, ele não resolve. */
export function ehCuringa(v: Voluntario, S?: Estado) {
  /* no modo da liderança, quem está livre entra em qualquer posto aberto
     que o prédio deixa (sexo do posto): conta o que a pessoa pode pegar,
     não o que ela marcou (13/10/2026) */
  if (S?.config.distribuir) {
    return funcoesAtivas(S).filter(f => podeNoPosto(S, v, f.nome) && contaNoPosto(S, v, f.nome)).length >= 2;
  }
  return Object.values(v.funcoes || {}).filter(n => n === 'titular' || n === 'reserva').length >= 2;
}
export function sugerirPlantao(S: Estado, data: string, qtd: number, fora?: ForaDoDia) {
  /* 19/11/2026 · NO SÁBADO PEQUENO o plantão entra no lugar de quem furar na
     FOTO ou na FILMAGEM: só quem pode pegar um dos postos do dia, e não o
     curinga de qualquer área (o da Projeção não cobre a câmera). Em todo dia
     de escala completa, o curinga de sempre. */
  const pequeno = postosDoSabadoPequeno(S, data);
  const doDia = pequeno ? funcoesDoDia(S, data) : [];
  const cobre = (v: Voluntario) => pequeno
    ? doDia.some(f => podeNoPosto(S, v, f.nome) && contaNoPosto(S, v, f.nome))
    : ehCuringa(v, S);
  return S.voluntarios
    .filter(v => v.ativo && cobre(v) &&
      !(v.indisponivel || []).includes(data) && !foraDe(fora, data, v.id) &&
      !ocupadoNoDia(S, data, v.id, null))
    .map(v => ({ id: v.id, nome: v.nome, carga: cargaJanela(S, v.id, data, S.config.janelaCarga), parado: diasDesdeUltima(S, v.id, data) }))
    .sort((a, b) => a.carga - b.carga || b.parado - a.parado || porNome(a, b))
    .slice(0, qtd).map(p => p.id);
}

/* O MÊS SEGUINTE, EM UM LUGAR SÓ — 20/09/2026.

   Esta aritmética estava copiada em dois lugares, nenhum deles em `lib/`:
   `app/api/cron/route.ts:125` e `app/painel/page.tsx:355`. Ela decide QUAL
   MÊS o botão "Montar" do líder e o robô do dia 26 agem sobre. As duas
   divergirem é o líder montar outubro e o robô montar novembro no mesmo dia,
   e nenhuma tela dizer que isso aconteceu.

   Mora aqui, ao lado de `MESES`, `cultosDoMes` e `diasDoMes`, que é onde o
   resto do vocabulário de calendário já estava. */
export const proxMes = (iso: string): { ano: number; mes: number } => {
  const [a, m] = iso.split('-').map(Number);
  return m === 12 ? { ano: a + 1, mes: 1 } : { ano: a, mes: m + 1 };
};

/* Empate de nome: o comparador de DUAS vias (`a.nome < b.nome ? -1 : 1`)
   devolve 1 nos dois sentidos quando os nomes são IGUAIS, e aí a ordem final
   passa a ser a ordem física com que o banco devolveu as linhas — que muda
   sozinha. É o mesmo defeito que `funcoesAtivas` já corrigiu para postos, e
   que não tinha sido replicado para pessoas. Duas Marias no mesmo ministério
   não é hipótese remota. O `id` é o desempate estável. */
type ComNome = { nome: string; id?: string; vid?: string };
const chaveEstavel = (x: ComNome) => x.id ?? x.vid ?? '';
export const porNome = (a: ComNome, b: ComNome) => {
  if (a.nome !== b.nome) return a.nome < b.nome ? -1 : 1;
  const ka = chaveEstavel(a), kb = chaveEstavel(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
};

/* Quem RECUSOU um posto num dia não volta no re-sorteio DAQUELE dia.

   Isto é um fato deste sorteio, não uma indisponibilidade que a pessoa
   declarou. Até 20/09 o motor transportava o fato escrevendo a data dentro de
   `v.indisponivel`, ou seja, inventando no objeto do voluntário uma linha que
   a tabela `indisponibilidades` não tem. O estrago era em três lugares, todos
   dentro da mesma sessão do navegador: `problemas()` passava a acusar "avisou
   que não pode, mas está em FOTO" depois que o líder repunha a pessoa;
   /time mostrava a data sob "Avisou que não pode"; e o motor deixava de ser
   função do estado que recebeu.

   Agora o fato é lido dos próprios slots, ANTES de o sorteio apagá-los, e
   viaja num mapa por dia. Um mapa e não um conjunto porque `aumentar`
   atravessa dias: remanejar alguém para o dia 11 precisa saber quem recusou
   o dia 11, não quem recusou o dia de onde a busca partiu. */
export type ForaDoDia = Map<string, Set<string>>;
export function quemRecusou(S: Estado, data: string): Set<string> {
  const out = new Set<string>();
  for (const sl of Object.values(S.escalas[data]?.slots || {}))
    if (sl?.vid && sl.status === 'recusado') out.add(sl.vid);
  return out;
}
const foraDe = (fora: ForaDoDia | undefined, data: string, vid: string) =>
  !!fora?.get(data)?.has(vid);

/* ------------------------------------------------------------- geração ----- */
/* `soQuemMarcou`: só a primeira passada (o sorteio de sempre). É o que
   `gerarMes` pede, para o mês inteiro tentar quem marcou antes de completar
   qualquer posto com quem não marcou. */
export function gerarDia(S: Estado, data: string, fora?: ForaDoDia, o: { soQuemMarcou?: boolean } = {}) {
  const dia = garantirDia(S, data);
  /* quem RECUSOU este dia não volta no re-sorteio deste dia. Lido dos slots
     ANTES de o sorteio apagá-los, e carregado à parte — ver `quemRecusou`.
     Quando `gerarMes` chama, o mapa já vem pronto para o mês inteiro. */
  const F: ForaDoDia = fora ?? new Map([[data, quemRecusou(S, data)]]);
  /* quem JÁ CONFIRMOU vale cadeado: a pessoa combinou o domingo dela e o
     sorteio não desmancha isso pelas costas do líder. Para trocar mesmo assim,
     o líder usa o select da tela (que avisa antes). */
  const intocavel = (nome: string) => {
    const sl = dia.slots[nome];
    return !!sl && (sl.fixo || sl.status === 'confirmado');
  };
  for (const f of funcoesAtivas(S)) {
    if (intocavel(f.nome)) continue;
    delete dia.slots[f.nome];
  }
  /* resto de função desativada — ou de função que este culto não tem (HEAD e
     transmissão num sábado de Follow) — não sobrevive nem bloqueia ninguém */
  const doDia = new Set(funcoesDoDia(S, data).map(f => f.nome));
  for (const nome of Object.keys(dia.slots)) {
    const meta = S.funcoes.find(f => f.nome === nome);
    if ((!meta || meta.ativa === false || !doDia.has(nome)) && !intocavel(nome)) delete dia.slots[nome];
  }
  /* `quantosPodem` e não `candidatos(...).length`: aqui só o número importa, e
     pontuar para descartar a pontuação custava 9,7% da geração do mês. A
     ORDEM que sai daqui é idêntica — é o mesmo filtro. */
  const ordem = funcoesDoDia(S, data)
    .map((f, i) => ({ f, i, n: quantosPodem(S, f.nome, data, { excluirOcupados: false, fora: F }) }))
    .sort((a, b) => a.n - b.n || a.i - b.i);

  for (const { f } of ordem) {
    /* 108 · o posto que o líder deu a alguém de fora da lista fica com ele */
    if (dia.slots[f.nome] || convidadoNoPosto(S, data, f.nome)) continue;
    const c = candidatos(S, f.nome, data, { fora: F });
    if (c.length) dia.slots[f.nome] = { vid: c[0].id, status: 'pendente', fixo: false };
  }
  repararDia(S, data, F);
  if (!o.soQuemMarcou) completarDia(S, data, F);
  dia.plantao = sugerirPlantao(S, data, S.config.plantaoQtd, F);
  return { vagas: vagasDe(S, data) };
}

/* A SEGUNDA PASSADA DO MODO DA LIDERANÇA (13/10/2026): o posto aberto que
   ninguém que marcou pôde pegar recebe quem está livre no time. Mesma ordem
   da primeira passada (o posto com menos gente que pode vem antes, para o
   posto de homens não perder o único homem livre para um setor qualquer) e
   o mesmo reparo depois, agora com o time inteiro. Posto fechado fica de
   fora: vazio, quem decide é a liderança. Devolve quantas vagas fechou. */
export function completarDia(S: Estado, data: string, fora?: ForaDoDia) {
  if (!S.config.distribuir) return 0;
  const F: ForaDoDia = fora ?? new Map([[data, quemRecusou(S, data)]]);
  const dia = garantirDia(S, data);
  const antes = vagasDe(S, data).length;
  const ordem = funcoesDoDia(S, data)
    .filter(f => !postoFechado(S, f.nome))
    .map((f, i) => ({ f, i, n: quantosPodem(S, f.nome, data, { excluirOcupados: false, fora: F, aberto: true }) }))
    .sort((a, b) => a.n - b.n || a.i - b.i);
  for (const { f } of ordem) {
    const sl = dia.slots[f.nome];
    if (sl?.vid || travado(sl) || convidadoNoPosto(S, data, f.nome)) continue;
    const c = candidatos(S, f.nome, data, { fora: F, aberto: true });
    if (c.length) dia.slots[f.nome] = { vid: c[0].id, status: 'pendente', fixo: false };
  }
  repararDia(S, data, F, true);
  return antes - vagasDe(S, data).length;
}

/* Slot que o remanejamento não pode desmanchar: travado no cadeado OU já
   confirmado pela pessoa. Mover alguém que confirmou é quebrar um combinado. */
const travado = (sl?: Slot | null) => !!sl && (sl.fixo || sl.status === 'confirmado');

/* O ORÇAMENTO DE BUSCA QUE ESTEVE AQUI, E POR QUE ELE SAIU — 19/09/2026.

   Durante algumas horas deste dia, este arquivo teve um teto de passos para o
   backtracking de `aumentar()`, com um comentário que dizia, em números, que
   ele derrubava o mês difícil de 5.591 ms para 711 ms.

   O número estava errado, e a explicação também. Medindo com o teto variando
   de 50 a 500.000 passos, em casos de 24 a 90 postos e de 17 a 60 pessoas, a
   cobertura sai IDÊNTICA e o tempo sai IDÊNTICO. Em 90 postos e 60 pessoas —
   cinco vezes o maior ministério da igreja — são 516/900 vagas preenchidas em
   ~1.100 ms com teto 50, com teto 3.000 e com teto 500.000.

   A razão é estrutural, e estava no próprio código o tempo todo: o conjunto
   `visto` registra o par (pessoa, dia) ANTES de recursar e nunca o solta.
   Então a busca já é limitada a pessoas × dias, que é pequeno. O teto nunca
   chegava a pesar porque nunca era alcançado.

   Um botão que não liga nada é pior que botão nenhum: o próximo a passar por
   aqui vai confiar nele, vai ajustá-lo para resolver alguma lentidão, e vai
   concluir que "não adiantou nada" sem descobrir onde o tempo realmente está.
   Por isso ele saiu, e por isso este comentário fica.

   ONDE O TEMPO ESTAVA DE VERDADE: nas quatro contagens por pessoa
   (`cargaJanela`, `escalasNoMes`, `furosJanela`, `diasDesdeUltima`), que
   varriam o Estado inteiro a cada chamada. A nota delas, mais acima, tem a
   medição e o resultado — 2.968 ms para 223 ms, com a mesma escala saindo do
   outro lado, provado em `scripts/engine-contagens.test.mjs`.

   A LIÇÃO, que vale mais que a correção: uma medição só prova causa quando
   VARIA aquilo que se afirma ser a causa. Eu tinha medido "antes e depois" de
   uma mudança que fez duas coisas ao mesmo tempo e creditei a errada. */

/* A ORDEM DA SEGUNDA PASSADA — 13/10/2026, auditoria.

   No modo de sempre, `aumentar` tenta os candidatos na ordem do sorteio, e
   tanto faz quem ele tira de lugar: todo mundo da lista marcou o posto. Na
   segunda passada do modo da liderança, não: a lista é o time inteiro, e o
   primeiro da ordem podia ser alguém que já estava num posto que MARCOU.
   O reparo tirava a pessoa de lá e punha outra que não marcou, mesmo havendo
   quem entrasse direto. Medido (revisão independente): RECEPÇÃO marcada só
   pela Ana, SETOR A sem ninguém, o Bruno livre depois do culto. Saía Ana no
   SETOR A e Bruno na RECEPÇÃO; com o Bruno chamado "Abel", a Ana ficava. A
   ordem alfabética decidia quem perdia o posto que marcou.

   Agora, na segunda passada, primeiro quem entra sem tirar ninguém de lugar
   (sem posto ao mesmo tempo no dia e dentro do teto), na ordem do sorteio;
   só depois quem precisa de remanejamento. Remanejar alguém para fora do
   posto que marcou passa a acontecer só quando é o único jeito de preencher
   mais uma vaga: todo `aumentar` que dá certo preenche uma vaga a mais.

   E A CONTA. A lista do time inteiro era pontuada de novo a cada passo da
   busca (carga e dias parado de cada pessoa), e no mês com vaga que ninguém
   pode pegar a busca percorre pessoa × dia inteiro: 30 pessoas, 20 postos,
   sábado e domingo, ia de 1,1 s para 12,2 s. A ordem de cada posto em cada
   dia vem uma vez só por passada (`memo`); quem cabe direto é conferido na
   hora, com o estado de agora. Fora da segunda passada, nada disso roda. */
type OrdemDaPassada = Map<string, Candidato[]>;
function semTirarNinguem(S: Estado, data: string, F: string, c: Candidato) {
  const ehSim = metaFuncao(S, F).simultanea;
  const slots = S.escalas[data]?.slots || {};
  let jaNesteDia = false;
  for (const fn in slots) {
    if (fn === F || slots[fn]?.vid !== c.id) continue;
    jaNesteDia = true;
    if (ehSim && metaFuncao(S, fn).simultanea) return false;
  }
  const [ano, mes] = data.split('-').map(Number);
  const limite = vol(S, c.id)?.limiteMes ?? S.config.limitePadrao;
  return escalasNoMes(S, c.id, ano, mes) + (jaNesteDia ? 0 : 1) <= limite;
}

function aumentar(S: Estado, data: string, F: string, visto: Set<string>, dias: string[], fora?: ForaDoDia, aberto = false, memo?: OrdemDaPassada): boolean {
  /* `ignorarLimite` de propósito: quem já bateu o teto do mês ainda é
     candidato AQUI, porque a linha mais abaixo confere o teto e, se ele
     estourou, tenta liberar um domingo dessa pessoa em outro dia. É esse
     remanejamento que `aumentar` existe para achar.
     `aberto` (13/10/2026): a segunda passada do modo da liderança. Posto
     fechado nunca abre, nem quando o reparo passa por ele. */
  const o = { excluirOcupados: false, ignorarLimite: true, fora, aberto: aberto && !postoFechado(S, F) };
  let lista: Candidato[];
  if (aberto) {
    const k = F + '|' + data;
    let ordem = memo?.get(k);
    if (!ordem) { ordem = candidatos(S, F, data, o); memo?.set(k, ordem); }
    const direto: Candidato[] = [], resto: Candidato[] = [];
    for (const c of ordem) (semTirarNinguem(S, data, F, c) ? direto : resto).push(c);
    lista = [...direto, ...resto];
  } else {
    lista = candidatos(S, F, data, o);
  }
  for (const c of lista) {
    const chave = c.id + '|' + data;
    if (visto.has(chave)) continue;
    visto.add(chave);

    /* candidato já ocupado hoje: só serve se conseguirmos liberar TODOS os
       slots que CONFLITAM com F (simultâneos, quando F é simultânea).
       Slot de função pós-culto não conflita; slot de função inativa é lixo
       e é só removido, sem repor. */
    const ehSim = metaFuncao(S, F).simultanea;
    const ocupadas = Object.entries(S.escalas[data]?.slots || {})
      .filter(([fn, sl]) => fn !== F && sl?.vid === c.id).map(([fn]) => fn);
    const conflitantes = ehSim ? ocupadas.filter(fn => metaFuncao(S, fn).simultanea) : [];
    if (conflitantes.length > 1) continue;
    if (conflitantes.some(fn => travado(S.escalas[data].slots[fn]))) continue;
    if (conflitantes.length === 1) {
      const ocup = conflitantes[0];
      const meta = S.funcoes.find(f => f.nome === ocup);
      const s2 = S.escalas[data].slots[ocup];
      delete S.escalas[data].slots[ocup];
      garantirDia(S, data).slots[F] = { vid: c.id, status: 'pendente', fixo: false };
      if (!meta || meta.ativa === false) return true;      // função morta: não repõe
      if (aumentar(S, data, ocup, visto, dias, fora, aberto, memo)) return true;
      delete S.escalas[data].slots[F];
      S.escalas[data].slots[ocup] = s2;
      continue;
    }
    if (ocupadas.length && !ehSim) {
      /* F é pós-culto: acumular é legal, não precisa liberar nada */
    } else if (ocupadas.length) {
      /* ocupado só em pós-culto e F simultânea: também é legal */
    }

    const [ano, mes] = data.split('-').map(Number);
    /* `??`: zero é teto. Mesma correção de `elegiveis`. */
    const limite = vol(S, c.id)?.limiteMes ?? S.config.limitePadrao;
    /* pôr esta pessoa aqui só gasta um DIA novo se ela ainda não está neste
       dia em nenhum outro posto. */
    const jaNesteDia = Object.values(S.escalas[data]?.slots || {}).some(x => x?.vid === c.id);
    const custa = jaNesteDia ? 0 : 1;
    if (escalasNoMes(S, c.id, ano, mes) + custa <= limite) {
      garantirDia(S, data).slots[F] = { vid: c.id, status: 'pendente', fixo: false };
      return true;
    }

    /* REMANEJAMENTO ENTRE DIAS: tirar a pessoa de outro dia para caber aqui.
       Só é neutro no teto quando tirar aquele posto LIBERA O DIA d2, ou seja,
       quando é o único posto dela lá. Sem essa guarda, quem tinha FOTO e
       EDIÇÃO no mesmo domingo perdia um dos dois, continuava naquele domingo,
       e ganhava mais um — um dia a mais no mês, acima do teto.

       Medido em 20/09: 17 pessoas, 11 postos, teto 2. Depois de `gerarDia` em
       todos os dias, ninguém acima do teto; depois da segunda passada de
       `gerarMes`, 6 das 17 com 3 domingos. O teste que deveria ter pego isso
       (`engine-tempo`, "ninguem passou do limite do mes") rodava com
       `limite: 10`, e o próprio arquivo escreve que nenhum ministério usa 10.
       Produção usa 4, e o Louvor usa 6: os dois valores quebrados. */
    for (const d2 of dias) {
      if (d2 === data) continue;
      const postosLa = Object.entries(S.escalas[d2]?.slots || {}).filter(([, sl]) => sl?.vid === c.id);
      if (postosLa.length !== 1) continue;
      for (const [F2, s] of postosLa) {
        if (travado(s)) continue;
        delete S.escalas[d2].slots[F2];
        garantirDia(S, data).slots[F] = { vid: c.id, status: 'pendente', fixo: false };
        if (aumentar(S, d2, F2, visto, dias, fora, aberto, memo)) return true;
        delete S.escalas[data].slots[F];
        S.escalas[d2].slots[F2] = s!;
      }
    }
  }
  return false;
}

export function repararDia(S: Estado, data: string, fora?: ForaDoDia, aberto = false) {
  const Fo: ForaDoDia = fora ?? new Map([[data, quemRecusou(S, data)]]);
  const memo: OrdemDaPassada | undefined = aberto ? new Map() : undefined;
  let n = 0;
  for (const F of vagasDe(S, data)) if (aumentar(S, data, F, new Set(), [data], Fo, aberto, memo)) n++;
  return n;
}

/* QUANDO A BUSCA DO MÊS NÃO TEM COMO ACHAR NADA (13/10/2026, auditoria).

   Toda vaga que `aumentar` preenche termina em alguém entrando sem tirar
   ninguém: num dia novo, o que pede folga no teto, ou num segundo posto do
   mesmo dia, o que só existe com posto que não é ao mesmo tempo (EDIÇÃO,
   depois do culto). Os remanejamentos no meio do caminho trocam gente de
   lugar e de dia, mas não criam folga. Então, com todo mundo ativo no teto
   do mês e todos os postos ao mesmo tempo (o Connect inteiro), não há vaga a
   preencher, e a busca de cada vaga percorria pessoa × dia à toa: num mês
   lotado de 36 pessoas e 16 postos, quase um segundo para não mudar nada.
   O "posto de função desligada" que a busca também descarta não conta: a
   primeira passada já tirou esses do dia. */
function aindaCabeAlguem(S: Estado, ano: number, mes: number, dias: string[]) {
  const temFolga = S.voluntarios.some(v => v.ativo && escalasNoMes(S, v.id, ano, mes) < (v.limiteMes ?? S.config.limitePadrao));
  if (temFolga) return true;
  return dias.some(d => funcoesDoDia(S, d).some(f => !f.simultanea));
}

export function gerarMes(S: Estado, ano: number, mes: number, aPartirDe?: string) {
  /* `diasDoMes` e não `cultosDoMes`: os eventos esporádicos da 54 entram no
     mesmo sorteio, com as mesmas regras, que é o pedido inteiro. */
  const todos = diasDoMes(S, ano, mes);
  /* dias antes do corte são história: contam na carga e no teto, mas nunca
     são regenerados nem usados como origem/destino de remanejamento */
  const dias = aPartirDe ? todos.filter(d => d >= aPartirDe) : todos;
  /* o mapa de recusas é montado para o mês INTEIRO antes do primeiro sorteio,
     porque `gerarDia` apaga os slots recusados e o remanejamento do segundo
     laço atravessa dias: ele precisa saber quem recusou o dia de DESTINO. */
  const fora: ForaDoDia = new Map(dias.map(d => [d, quemRecusou(S, d)]));
  for (const d of dias) gerarDia(S, d, fora, { soQuemMarcou: true });
  for (const D of dias) {
    for (const F of vagasDe(S, D)) aumentar(S, D, F, new Set(), dias, fora);
  }
  /* modo da liderança (13/10/2026): só depois de o MÊS INTEIRO ter tentado
     quem marcou cada posto. Completar dia a dia, dentro do primeiro laço,
     gastaria no domingo 1 o teto de quem é o único que marcou um posto do
     domingo 3. */
  if (S.config.distribuir) {
    for (const d of dias) completarDia(S, d, fora);
    const memo: OrdemDaPassada = new Map();
    for (const D of dias) {
      for (const F of vagasDe(S, D)) {
        if (!aindaCabeAlguem(S, ano, mes, dias)) break;
        aumentar(S, D, F, new Set(), dias, fora, true, memo);
      }
    }
  }
  for (const d of dias) S.escalas[d].plantao = sugerirPlantao(S, d, S.config.plantaoQtd, fora);
  return dias.map(d => ({ data: d, vagas: vagasDe(S, d) }));
}

/* ------------------------------------------------------------- problemas --- */
/* `foco` são os postos que o problema aponta. Sem isso o aviso era só uma
   frase: "Fulano está em PROJEÇÃO e ILUMINAÇÃO ao mesmo tempo" e o líder que
   se virasse para achar as duas linhas numa lista de nove. Com o foco, a
   frase vira caminho. */
export type Problema = { grau: 'erro' | 'aviso'; texto: string; foco?: string[] };

export function problemas(S: Estado, data: string): Problema[] {
  const dia = S.escalas[data];
  const out: Problema[] = [];
  if (!dia) return out;

  const porPessoa: Record<string, string[]> = {};
  for (const [fn, slot] of Object.entries(dia.slots || {})) {
    if (slot?.vid) (porPessoa[slot.vid] ||= []).push(fn);
  }
  for (const [vid, fns] of Object.entries(porPessoa)) {
    if (fns.length < 2) continue;
    const sim = fns.filter(f => metaFuncao(S, f).simultanea);
    if (sim.length >= 2) out.push({ grau: 'erro', foco: sim, texto: `${nomeDe(S, vid)} está em ${sim.join(' e ')} ao mesmo tempo.` });
    else out.push({ grau: 'aviso', foco: fns, texto: `${nomeDe(S, vid)} está em duas funções (${fns.join(' + ')}).` });
  }
  for (const [fn, slot] of Object.entries(dia.slots || {})) {
    const v = vol(S, slot?.vid);
    if (v && (v.indisponivel || []).includes(data)) {
      out.push({ grau: 'erro', foco: [fn], texto: `${v.nome} avisou que não pode neste dia, mas está em ${fn}.` });
    }
  }
  const vagas = vagasDe(S, data);
  if (vagas.length) out.push({ grau: 'erro', foco: vagas, texto: `Sem ninguém em ${vagas.join(', ')}.` });
  return out;
}

/* Quem está escalado neste dia e ainda não respondeu. Uma mensagem só, para o
   grupo, com os nomes.

   Por que isso não existia e por que faz falta: 50 das 64 escalações futuras
   estão pendentes. A cobrança que já existia era individual (msgCobranca, um
   WhatsApp por pessoa, no painel) ou era sobre DISPONIBILIDADE do mês, que é
   outra pergunta. Cobrar confirmação de um domingo, no grupo, de uma vez, não
   tinha botão em lugar nenhum, e é o que o líder faz na terça de manhã. */
/* 26/10/2026 · `rotulo`: como cada pessoa aparece na frase. O padrão é o nome,
   que é o que o líder cola no grupo. O robô do WhatsApp passa o @ do telefone,
   para a menção avisar a pessoa (lib/robo-grupos.ts). O resto da frase é o mesmo. */
export function msgConfirmar(S: Estado, data: string, link = '',
  rotulo: (vid: string) => string = (vid) => nomeDe(S, vid)) {
  const dia = S.escalas[data];
  const faltam = funcoesDoDia(S, data)
    .map(f => dia?.slots?.[f.nome])
    .filter(sl => sl?.vid && (sl.status || 'pendente') === 'pendente')
    .map(sl => rotulo(sl!.vid!));
  const nomes = [...new Set(faltam)];
  if (!nomes.length) return '';
  const quem = nomes.length === 1 ? nomes[0]
    : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  const deQue = dia?.evento ? `do ${dia.evento}` : tipoDoDia(data) === 'follow' ? 'do Follow de sábado' : 'de domingo';
  const cab = `${quem}: vocês estão na escala ${deQue} (${fmtDia(data)}) `
    + `e ainda falta confirmar. `;
  const fim = `Se não puder, marca "não posso" que eu chamo outra pessoa, sem problema.`;
  return link
    ? `${cab}Toquem em EU VOU por aqui:\n${link}\n\n${fim}`
    : `${cab}Entrem no link de vocês e toquem em EU VOU. ${fim}`;
}

/* A COR DO DIA, EM UM LUGAR SÓ — 20/09/2026.

   Esta decisão estava escrita duas vezes: aqui, dentro de `resumoDia`, e à
   mão dentro de `app/painel/page.tsx`, na função `leitura()`. As duas JÁ
   DIVERGIRAM uma vez, em 05/09: "1 não pode" saía âmbar na visão geral e
   vermelho no bloco de baixo, na mesma rolagem. O comentário que conta essa
   história ainda está no painel, e ele termina dizendo "a regra agora é a
   mesma dos dois lados" — o que era verdade naquele dia e continuaria sendo
   por acaso, até a próxima regra nova entrar só de um lado.

   Cor é a primeira coisa que se lê num painel. Se ela discorda de si mesma,
   o líder para de confiar na cor, e aí o painel inteiro vira decoração.

   A regra: falta gente (vaga, furo ou recusa) = vermelho; ninguém respondeu
   ainda = âmbar; o resto = verde. */
export type Situacao = 'ok' | 'atencao' | 'critico';
export function classificar(n: {
  vagas: number; furos: number; recusados: number; pendentes: number;
}): Situacao {
  if (n.vagas > 0 || n.furos > 0 || n.recusados > 0) return 'critico';
  return n.pendentes > 0 ? 'atencao' : 'ok';
}

export function resumoDia(S: Estado, data: string) {
  const dia = S.escalas[data];
  const ativos = funcoesDoDia(S, data);
  const preenchidos = ativos.filter(f => dia?.slots?.[f.nome]?.vid);
  const confirmados = preenchidos.filter(f => dia.slots[f.nome].status === 'confirmado');
  const recusados = preenchidos.filter(f => dia.slots[f.nome].status === 'recusado');
  const furos = preenchidos.filter(f => dia.slots[f.nome].status === 'furou');
  const pendentes = preenchidos.filter(f => (dia.slots[f.nome].status || 'pendente') === 'pendente');
  const vagas = vagasDe(S, data);
  /* 108 · os postos com alguém de fora da lista: cobertos, sem confirmação.
     `preenchidos` continua sendo quem é da lista (é a base de "confirmados
     de N"); quem mostra "postos preenchidos" soma os dois. */
  const convidados = ativos.filter(f => !!convidadoNoPosto(S, data, f.nome)).length;
  const situacao = classificar({
    vagas: vagas.length, furos: furos.length,
    recusados: recusados.length, pendentes: pendentes.length,
  });
  return {
    total: ativos.length, preenchidos: preenchidos.length, convidados,
    confirmados: confirmados.length, pendentes: pendentes.length,
    recusados: recusados.length, furos: furos.length, vagas, situacao,
  };
}

/* ------------------------------------------------------------- mensagens --- */
/* ------------------------------------------------ grupos por área e link ---

   O LINK QUE VAI NO GRUPO NÃO É O LINK PESSOAL. O link `/eu/<token>` é a
   chave da pessoa: quem abre confirma, recusa e mexe na disponibilidade dela.
   Um link de cada um numa mensagem de grupo entregaria a chave de todo mundo
   para o grupo inteiro. O que vai no grupo é UM link por ministério
   (`/confirmar/<ministério>`): no celular que já abriu o próprio link ele leva
   direto à página da pessoa; nos outros, cai na porta da equipe, onde ela se
   identifica pelo PIN. Ver `components/PortaDoVoluntario.tsx`. */
const chaveDaFuncao = (f: Funcao) => f.id || f.nome;
export const funcaoNoGrupo = (g: GrupoZap, f: Funcao) =>
  g.funcoes.includes(chaveDaFuncao(f)) || g.funcoes.includes(f.nome);

/** Os grupos que dá para usar: com nome e com ao menos uma função que existe. */
export function gruposValidos(S: Estado): GrupoZap[] {
  const lista = Array.isArray(S.config.grupos) ? S.config.grupos : [];
  return lista
    .filter(g => !!g && typeof g.nome === 'string' && !!g.nome.trim()
      && Array.isArray(g.funcoes) && S.funcoes.some(f => f.ativa !== false && funcaoNoGrupo(g, f)))
    /* grupo gravado sem id (à mão, ou por versão antiga) ganha um pelo nome:
       sem isso, a chave da lista e a marca de "enviado" ficavam repartidas */
    .map(g => (g.id ? g : { ...g, id: 'nome:' + g.nome.trim() }));
}

/* A CONTA DE UM RECORTE DO DIA, COM AS PALAVRAS DA TELA. O dia diz
   "1 não pode", "1 furou", "2 sem resposta", "1 sem ninguém" (leitura.ts);
   a linha do grupo não pode chamar o mesmo posto por outro nome. */
export type ContaDoRecorte = {
  postos: number; preenchidos: number;
  vagas: number; recusados: number; furos: number; semResposta: number;
};
export function contaDoRecorte(S: Estado, data: string, grupo?: GrupoZap): ContaDoRecorte {
  const dia = S.escalas[data];
  const c: ContaDoRecorte = { postos: 0, preenchidos: 0, vagas: 0, recusados: 0, furos: 0, semResposta: 0 };
  for (const f of funcoesDoDia(S, data)) {
    if (grupo && !funcaoNoGrupo(grupo, f)) continue;
    c.postos++;
    const sl = dia?.slots?.[f.nome];
    /* 108 · alguém de fora da lista cobre o posto e não tem o que responder */
    if (!sl?.vid && convidadoNoPosto(S, data, f.nome)) { c.preenchidos++; continue; }
    if (!sl?.vid) { c.vagas++; continue; }
    if (sl.status === 'recusado') { c.recusados++; continue; }
    if (sl.status === 'furou') { c.furos++; continue; }
    c.preenchidos++;
    if ((sl.status || 'pendente') === 'pendente') c.semResposta++;
  }
  return c;
}

/* `fora` (19/11/2026): os postos do grupo que o sábado pequeno deixou de
   fora. Vazio em todo dia de escala completa. */
export type GrupoDoDia = { grupo: GrupoZap; funcoes: Funcao[]; conta: ContaDoRecorte; fora: Funcao[] };
/** Cada grupo válido com a parte dele NESTE dia (só os postos que valem no tipo do dia). */
export function gruposDoDia(S: Estado, data: string): GrupoDoDia[] {
  const doDia = funcoesDoDia(S, data);
  return gruposValidos(S).map(grupo => ({
    grupo,
    funcoes: doDia.filter(f => funcaoNoGrupo(grupo, f)),
    conta: contaDoRecorte(S, data, grupo),
    fora: foraDoSabadoPequeno(S, data, grupo),
  }));
}

/* O QUE VAI EM CADA GRUPO, EM UM LUGAR SÓ (19/11/2026). O "Mandar nos
   grupos" da Escala e o robô do WhatsApp (lib/robo-grupos.ts) montavam cada
   um a sua linha; agora as duas saem daqui. Grupo com posto no dia: a parte
   dele da escala. Grupo sem posto no sábado pequeno: a linha escrita. Grupo
   sem nada no dia: vazio, como sempre (o robô pula). */
export type MensagemDoGrupo = { texto: string; ass: string; vazio: boolean; linha: boolean };
export function mensagemDoGrupo(S: Estado, data: string, x: GrupoDoDia, link: string, agora?: Date): MensagemDoGrupo {
  const ass = assinaturaDoEnvio(S, data, x.grupo);
  if (x.funcoes.length) return { texto: msgEscala(S, data, { link, grupo: x.grupo, agora }), ass, vazio: false, linha: false };
  const linha = x.fora.length ? msgSemPostoNoSabado(S, data, x.grupo, agora) : '';
  if (linha) return { texto: linha, ass, vazio: false, linha: true };
  return { texto: '', ass, vazio: true, linha: false };
}

/** O endereço público: quem está em escalas.guiaservir.com manda guiaservir.com, que é o que todo mundo conhece. */
export function sitePublico(base: string) {
  try {
    const u = new URL(base);
    /* o endereço da Vercel (escala-midia-*.vercel.app) também: o voluntário
       é reconhecido em guiaservir.com, não no endereço técnico do líder */
    return /(^|\.)guiaservir\.com$/i.test(u.hostname) || /\.vercel\.app$/i.test(u.hostname)
      ? 'https://guiaservir.com' : u.origin;
  } catch { return (base || '').replace(/\/+$/, ''); }
}
/** O link do grupo: um só por ministério, nunca o token de ninguém.
    107 · `cheguei` é o do cartaz da porta e do recado do dia. */
export function linkDoVoluntario(base: string, slug: string | null | undefined,
  para: 'confirmar' | 'disponibilidade' | 'cheguei' = 'confirmar') {
  if (!base || !slug) return '';
  return `${sitePublico(base)}/${para}/${encodeURIComponent(slug)}`;
}

/* O QUE FOI MANDADO, PARA SABER SE MUDOU DEPOIS. Só entra quem está em cada
   posto e o recado: a pessoa confirmar muda o texto ("(confirmou)") mas não
   pede mensagem nova; trocar alguém ou abrir uma vaga pede. */
export function assinaturaDoEnvio(S: Estado, data: string, grupo?: GrupoZap) {
  const dia = S.escalas[data];
  const partes: string[] = [];
  /* 19/11/2026 · O SÁBADO PEQUENO. O grupo sem posto nele recebe só a linha
     escrita: a assinatura é a dessa linha (os postos que ficaram de fora),
     sem o recado, que a linha não leva. No grupo misto (Filmagem e Câmeras:
     FILMAGEM fica, CÂMERA sai), os que saíram entram na conta. Em todo dia
     de escala completa `fora` é vazio, e a assinatura é a de antes. */
  const fora = grupo ? foraDoSabadoPequeno(S, data, grupo) : [];
  const doDia = funcoesDoDia(S, data);
  if (grupo && fora.length && !doDia.some(f => funcaoNoGrupo(grupo, f))) {
    return hashDasPartes(['linha=' + fora.map(f => f.id || f.nome).sort().join(',')]);
  }
  for (const f of doDia) {
    if (grupo && !funcaoNoGrupo(grupo, f)) continue;
    const sl = dia?.slots?.[f.nome];
    const vago = !sl?.vid || sl.status === 'recusado' || sl.status === 'furou';
    /* 108 · quem é de fora da lista entra pelo texto: mudar "Guest" para
       "Guest Rafa" depois do envio pede mensagem nova. Posto sem ele
       continua com o '-' de antes, e a assinatura dos dias que já foram
       mandados não muda. */
    const conv = convidadoNoPosto(S, data, f.nome);
    /* pela chave da função, e em ordem: renomear ou reordenar postos não
       muda quem foi chamado, e não pode acusar "mudou depois do envio" */
    partes.push(`${f.id || f.nome}=${conv ? 'c:' + conv : vago ? '-' : sl!.vid}`);
  }
  partes.sort();
  if (fora.length) partes.push('sem=' + fora.map(f => f.id || f.nome).sort().join(','));
  if (!grupo) partes.push('p=' + [...(dia?.plantao || [])].sort().join(','));
  partes.push('o=' + (dia?.obs || ''));
  /* o setlist que entra depois do envio é motivo de mandar de novo. Só entra
     na conta quando existe: o dia sem repertório guarda a assinatura de antes */
  const rep = repertorioDoDia(S, data);
  if (rep.length) partes.push('r=' + rep.map(l => l.url).join(','));
  /* 105 · as músicas e o tom também: mudar a música ou o tom depois do envio
     pede mensagem nova. Só entra na conta quando existe, pela mesma razão. */
  const mus = musicasDoDia(S, data);
  /* 02/10/2026: a nota da música passou a ir na mensagem (as observações),
     então mudar a nota também pede mensagem nova. E o Lead (quem conduz),
     à noite: só entra quando existe, para a assinatura de quem não usa
     continuar a mesma. */
  /* 111 · o compasso vai na mensagem ao lado do BPM: mudar pede mensagem
     nova. Só entra quando existe, e a assinatura de antes não muda. */
  if (mus.length) partes.push('m=' + mus.map(i => `${i.titulo}/${i.tom || ''}/${i.bpm || ''}/${i.nota || ''}${i.quem ? `/q:${i.quem}` : ''}${i.compasso ? `/c:${i.compasso}` : ''}`).join(','));
  /* 116 · o dress code vai na mensagem: mudar a cor, o estilo ou as
     orientações depois do envio pede mensagem nova. Só entra quando existe:
     o dia sem dress code guarda a assinatura de antes (e o robô não reenvia) */
  if (dia?.dressCode) partes.push('d=' + parteDaAssinaturaDoDress(dia.dressCode));
  return hashDasPartes(partes);
}
/* a conta de sempre (djb2 com xor, em base 36): mudar a conta muda a
   assinatura de todo dia já mandado, e o robô manda tudo de novo */
function hashDasPartes(partes: string[]) {
  let h = 5381;
  for (const ch of partes.join('|')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

export function msgEscala(S: Estado, data: string,
  opts: { link?: string; grupo?: GrupoZap; agora?: Date } = {}) {
  const dia = S.escalas[data] || { slots: {}, plantao: [], obs: '' };
  const g = opts.grupo;
  /* `dia.evento` e não só `data`: sem ele a mensagem do grupo saía dizendo
     "Escala de domingo (15/10)" numa QUINTA de evento. A tela já acertava,
     porque passa o evento; a mensagem ficou para trás quando a 54 criou o
     terceiro tipo de dia, e é ela que vai para o WhatsApp de todo mundo. */
  const L: string[] = [saudacaoNaHora(S.config.saudacao, opts.agora),
    `${tituloDoCulto(data, dia.evento)} (${fmtDia(data)})${g ? ` · ${g.nome.trim()}` : ''}`, ''];
  /* 19/11/2026 · O SÁBADO PEQUENO, dito com todas as letras: no geral, que o
     sábado é só de foto e filmagem; no grupo misto, os postos dele que não
     servem. Dia de escala completa não ganha linha nenhuma. */
  const pequeno = postosDoSabadoPequeno(S, data);
  if (pequeno) {
    const fora = g ? foraDoSabadoPequeno(S, data, g) : [];
    if (!g) L.push(`Neste sábado vamos precisar só de ${rotuloDoSabadoPequeno(S, pequeno)}.`, '');
    else if (fora.length) L.push(`Neste sábado não vamos precisar de ${juntarComE(fora.map(f => f.nome))}.`, '');
  }
  for (const f of funcoesDoDia(S, data)) {
    /* no recorte de um grupo, só as funções dele; a vaga aberta continua
       aparecendo, e é justamente ali que alguém pode cobrir */
    if (g && !funcaoNoGrupo(g, f)) continue;
    const sl = dia.slots?.[f.nome];
    L.push(f.nome);
    /* 108 · quem é de fora da lista vai como o líder escreveu ("Guest",
       "Guest Rafa"), sem situação: não confirma pelo link */
    const conv = convidadoNoPosto(S, data, f.nome);
    /* mostrar quem já confirmou é o empurrão mais barato que existe: o
       compromisso deixa de ser combinado no privado e passa a ser público. */
    if (!sl?.vid) L.push(conv || '*** PRECISO DE ALGUÉM ***');
    else if (sl.status === 'confirmado') L.push(`${nomeDe(S, sl.vid)} (confirmou)`);
    else if (sl.status === 'recusado') L.push('*** PRECISO DE ALGUÉM ***');
    else if (sl.status === 'furou') L.push('*** PRECISO DE ALGUÉM ***');
    else L.push(`${nomeDe(S, sl.vid)} (falta confirmar)`);
    L.push('');
  }
  /* o plantão cobre o dia inteiro, não uma área: vai só na escala completa */
  if (!g && dia.plantao?.length) {
    L.push('PLANTÃO (entra se alguém furar)');
    dia.plantao.forEach(p => L.push(nomeDe(S, p)));
    L.push('');
  }
  if (dia.obs) { L.push(dia.obs); L.push(''); }
  /* o setlist do dia, em todos os recortes: a banda, o vocal e o som ensaiam
     a mesma lista */
  const rep = repertorioDoDia(S, data);
  /* 105 · as músicas da ordem, com o tom e o BPM, e depois os links.

     COMO O LOUVOR ESCREVE — 02/10/2026, noite. O Arthur mandou a escala do
     domingo copiada do grupo do Louvor ("as mensagens tem que sair assim"):
     um bloco REPERTÓRIO só, primeiro as músicas ('1. Canção A (E, 67 BPM) Lead -
     Lia') e logo embaixo os links das plataformas. Era assim desde a 105;
     à tarde eu tinha invertido (links primeiro, "SETLIST: TOM E BPM" à
     parte), lendo na sugestão do Louvor uma regra para a mensagem que ela
     dava para a página de quem serve. Voltou. As observações das músicas,
     quando existem, vêm logo depois do bloco. */
  const mus = musicasDoDia(S, data);
  if (rep.length || mus.length) {
    L.push('REPERTÓRIO');
    mus.forEach((it, i) => L.push(linhaDaMusica(it, i + 1)));
    for (const l of rep) L.push(`${l.nome}: ${l.url}`);
    L.push('');
  }
  const obs = observacoesDasMusicas(mus);
  if (obs.length) { L.push('OBSERVAÇÕES'); obs.forEach(o => L.push(o)); L.push(''); }
  /* 116 · o dress code, em todos os recortes (a banda, o vocal e o som se
     vestem igual), com o link das cores e das inspirações. O endereço é o
     do link de confirmar (já o público: guiaservir.com) */
  if (dia.dressCode) {
    let site: string | null = null;
    try { site = opts.link ? new URL(opts.link).origin : null; } catch { site = null; }
    linhasDoDressCode(dia.dressCode, site).forEach(l => L.push(l));
    L.push('');
  }
  /* quem já salvou os Ajustes alguma vez guardou o rodapé padrão ANTIGO,
     que fala em "link pessoal". Ao lado do link do grupo (que é o mesmo para
     todos), ele vira o novo; texto que o líder escreveu fica como está. */
  /* pela primeira frase, e não pelo texto inteiro: o Serviço do Culto nasceu
     com outra variação do padrão antigo ("...já indica quem cobre.", migração
     12), e um espaço no fim já fazia a comparação exata falhar (auditoria 4) */
  const rodape = opts.link
    ? (S.config.rodape || '').replace(/^\s*Confirma no seu link pessoal até \{PRAZO\}\.\s*/, 'Confirma até {PRAZO}. ').trim()
    : (S.config.rodape || '');
  L.push(rodape.replace('{PRAZO}', prazoDoDia(S, data)));
  if (opts.link) L.push(`Confirma por aqui: ${opts.link}`);
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function msgConvite(S: Estado, vid: string, base: string) {
  const v = vol(S, vid);
  if (!v) return '';
  return `${v.nome.trim()}, esse é o seu link pessoal da escala${S.equipe ? ` de ${S.equipe}` : ''}. `
    + `Salva no favorito: sempre que você for escalado, é aqui que você confirma e é aqui que você avisa quando não pode.\n\n`
    + `${base}/eu/${v.token}`;
}

export function msgCobranca(S: Estado, vid: string, data: string, base: string) {
  const v = vol(S, vid);
  const dia = S.escalas[data];
  const fns = Object.entries(dia?.slots || {}).filter(([, s]) => s?.vid === vid).map(([f]) => f);
  const deQue = dia?.evento ? `do ${dia.evento}` : tipoDoDia(data) === 'follow' ? 'do Follow de sábado' : 'de domingo';
  return `${(v?.nome || '').trim()}, você está na escala ${deQue} (${fmtDia(data)}) em ${fns.join(' e ')}. `
    + `Confirma no seu link até ${prazoDoDia(S, data)}?\n${base}/eu/${v?.token}#confirmar`;
}

export function msgColeta(S: Estado, ano: number, mes: number, _base: string, link = '', agora?: Date) {
  const doms = domingosDoMes(ano, mes).map(fmtDia).join(', ');
  const sabs = sabadosDoFollow(ano, mes).map(fmtDia).join(', ');
  return `${saudacaoNaHora(S.config.saudacao, agora)}\n\nVou montar a escala de ${MESES[mes - 1]}. Domingos: ${doms}.`
    + (sabs ? `\nFollow (sábado): ${sabs}.` : '') + `\n\n`
    + (link
      ? `Marca só os dias em que você NÃO pode, por este link:\n${link}\n`
      : `Entra no seu link pessoal e marca só os dias em que você NÃO pode. `)
    + `Quem não marcar nada entra no rodízio normal.`
    + `\n\nSe você quer aprender uma função nova, me chama que eu encaixo você como dupla de treino.`;
}

/* ------------------------------------------- auditoria do que foi declarado

   O que o sistema consegue afirmar sozinho é pouco, e o pouco tem que ser
   certo: alerta falso ensina o líder a ignorar o painel.

   NÃO serve como sinal: a pessoa ser titular em duas áreas simultâneas. Isso
   é o normal de quem serve — num domingo ela faz uma, no outro faz a outra, e
   o banco já impede as duas no mesmo culto. Acusar isso enche a tela de gente
   inocente.

   Serve como sinal:

   1. PILAR ÚNICO. Se esta declaração estiver errada, a área fica com uma
      pessoa ou com nenhuma. Não julga a pessoa, mede o risco: é o que decide
      o que o líder confere primeiro.

   2. SEM GRADIENTE. Marcou 4 ou mais áreas, todas exatamente no mesmo nível,
      nada conferido. Ninguém tem competência idêntica em 4 coisas diferentes;
      é a assinatura de quem tocou uma vez em cada chip e saiu.

   Nada bloqueia ninguém. O resultado é uma fila de conferência ordenada por
   quanto a escala depende daquilo estar certo.                              */
export type Suspeita = {
  vid: string; nome: string; motivo: 'pilar_unico' | 'sem_gradiente';
  areas: string[]; nivel?: Nivel; texto: string;
};

/* Quantas pessoas seguem aptas nesta área se tirarmos esta pessoa. */
function aptosSem(S: Estado, funcao: string, vid: string) {
  return S.voluntarios.filter(v =>
    v.ativo && v.id !== vid && podeNoPosto(S, v, funcao)
    && ['titular', 'reserva'].includes(nivelEfetivo(v, funcao) as string)).length;
}

export function declaracoesSuspeitas(S: Estado): Suspeita[] {
  /* MODO DA LIDERANÇA (13/10/2026): nenhuma declaração segura a escala. No
     posto aberto o que a pessoa marcou é só a ordem da fila (quem não marcou
     entra depois); no fechado, declaração sem conferência nem entra no
     sorteio. "A escala inteira depende desta declaração" seria mentira, e
     alerta falso ensina o líder a ignorar o painel. A fila de conferência
     (`filaDeConferencia`) continua: conferir é como a liderança marca. */
  if (S.config.distribuir) return [];
  const out: Suspeita[] = [];
  const ativas = funcoesAtivas(S).map(f => f.nome);
  for (const v of S.voluntarios) {
    if (!v.ativo) continue;
    const areas = Object.keys(v.funcoes || {}).filter(f => ativas.includes(f));
    const naoConferidas = areas.filter(f => !confirmada(v, f));
    if (!naoConferidas.length) continue;
    const p = v.nome.trim();

    const pilar = naoConferidas.filter(f =>
      ['titular', 'reserva'].includes(v.funcoes[f]) && aptosSem(S, f, v.id) <= 1);
    if (pilar.length) {
      const detalhe = pilar.map(f => {
        const n = aptosSem(S, f, v.id);
        return `${f} (fica com ${n === 0 ? 'ninguém' : '1 pessoa'})`;
      }).join(', ');
      out.push({
        vid: v.id, nome: v.nome, motivo: 'pilar_unico', areas: pilar,
        texto: `A escala inteira depende desta declaração de ${p}: ${detalhe}. `
          + `Ninguém conferiu ainda, então confira estas primeiro.`,
      });
    }

    const niveis = new Set(naoConferidas.map(f => v.funcoes[f]));
    if (naoConferidas.length >= 4 && niveis.size === 1) {
      const nivel = [...niveis][0];
      out.push({
        vid: v.id, nome: v.nome, motivo: 'sem_gradiente', areas: naoConferidas, nivel,
        texto: `${p} marcou ${naoConferidas.length} áreas e todas exatamente como ${nivel}, `
          + `sem diferença nenhuma entre elas. Vale perguntar em quais dessas a pessoa realmente `
          + `segura sozinha e em quais ela prefere estar acompanhada.`,
      });
    }
  }
  /* risco primeiro: o que quebra a escala antes do que só parece estranho */
  return out.sort((a, b) =>
    (a.motivo === 'pilar_unico' ? 0 : 1) - (b.motivo === 'pilar_unico' ? 0 : 1)
    || b.areas.length - a.areas.length
    || porNome(a, b));
}

/* A fila de conferência do líder, uma área por vez: quem declarou o quê e
   ainda não passou por ninguém. Área vazia some da fila. */
export function filaDeConferencia(S: Estado) {
  return funcoesAtivas(S).map(f => ({
    funcao: f.nome, funcaoId: f.id,
    pendentes: S.voluntarios
      .filter(v => v.ativo && v.funcoes?.[f.nome] && !confirmada(v, f.nome))
      .map(v => ({ id: v.id, nome: v.nome, declarou: v.funcoes[f.nome], efetivo: nivelEfetivo(v, f.nome)! }))
      .sort(porNome),
  })).filter(x => x.pendentes.length);
}

/* O QUE A REGRA DO PRÉDIO ESTÁ SEGURANDO HOJE.
   Uma regra que o sistema aplica sozinho e em silêncio é uma vaga que fica
   vazia sem ninguém entender por quê. Esta função existe para a tela poder
   dizer a frase inteira: quem falta informar, e qual posto ficou sem gente.

   `semSexo` só lista quem a falta de informação realmente atrapalha — alguém
   habilitado num posto que exige. Pedir o sexo de quem só serve na Projeção
   seria coletar dado por coletar. */
export function pendenciasDeSexo(S: Estado) {
  const comExigencia = funcoesAtivas(S).filter(f => f.exigeSexo);
  const ativos = S.voluntarios.filter(v => v.ativo);

  /* no modo da liderança, quem não marcou também pode ir para o posto
     aberto que exige: o sexo de todo mundo passa a importar ali (13/10/2026) */
  const semSexo = ativos
    .filter(v => !v.sexo && comExigencia.some(f => nivelNoSorteio(S, v, f.nome, !postoFechado(S, f.nome))))
    .map(v => ({ id: v.id, nome: v.nome }))
    .sort(porNome);

  /* posto que exige e não tem ninguém que possa: a vaga nunca vai preencher */
  const postosSemNinguem = comExigencia
    .filter(f => !ativos.some(v => podeNoPosto(S, v, f.nome) && contaNoPosto(S, v, f.nome)))
    .map(f => ({ nome: f.nome, exigeSexo: f.exigeSexo! }));

  /* já está escalado num posto que não aceita: entrou antes da regra existir */
  const escaladosErrados: { data: string; funcao: string; nome: string }[] = [];
  for (const [data, dia] of Object.entries(S.escalas)) {
    for (const [fn, slot] of Object.entries(dia.slots || {})) {
      if (!slot?.vid) continue;
      const v = S.voluntarios.find(x => x.id === slot.vid);
      if (v && !podeNoPosto(S, v, fn)) escaladosErrados.push({ data, funcao: fn, nome: v.nome });
    }
  }
  escaladosErrados.sort((a, b) => (a.data < b.data ? -1 : 1));

  return { semSexo, postosSemNinguem, escaladosErrados };
}

/* OS POSTOS EM QUE NINGUÉM DO TIME PODE ENTRAR, pela regra deste ministério.
   É a conta que o Painel faz no banco (`painel_ministerio.funcoes_sem_gente`:
   posto sem ninguém habilitado). No modo da liderança essa conta mente para
   o posto aberto, que qualquer um do time pega; a tela usa esta (13/10/2026). */
export function postosSemQuemPossa(S: Estado): string[] {
  const ativos = S.voluntarios.filter(v => v.ativo);
  return funcoesAtivas(S)
    .filter(f => !ativos.some(v => podeNoPosto(S, v, f.nome) && contaNoPosto(S, v, f.nome)))
    .map(f => f.nome);
}

/* ----------------------------------------------------------- diagnóstico --- */
export function saudeDoTime(S: Estado) {
  const ref = hojeISO();
  const funcoes = funcoesAtivas(S).map(f => {
    /* quem NÃO PODE entrar no posto não conta como gente da área. Contar
       fazia o painel dizer "ok, 21 pessoas" para um posto de homens em que
       só 9 podem entrar — o mesmo jeito de mentir que já tinha acontecido
       ao contar declaração não conferida como titular. */
    const ativos = S.voluntarios.filter(v => v.ativo && podeNoPosto(S, v, f.nome));
    const aptos = ativos.filter(v => contaNoPosto(S, v, f.nome));
    const treino = ativos.filter(v => nivelEfetivo(v, f.nome) === 'treino');
    /* MODO DA LIDERANÇA (13/10/2026): no posto aberto conta o time inteiro
       que o prédio deixa entrar; no fechado, quem a liderança marcou. Nos
       dois o que pesa é QUANTOS, não o nível: "sem titular" num posto que a
       liderança distribui é cobrar uma coisa que ninguém prometeu. */
    if (S.config.distribuir) {
      const fechado = postoFechado(S, f.nome);
      const n = aptos.length;
      const grau = n <= 1 ? 'critico' : n === 2 ? 'atencao' : 'ok';
      const texto = n === 0 ? (fechado ? 'ninguém marcado pela liderança' : 'ninguém pode entrar')
        : n === 1 ? 'uma pessoa só' : n === 2 ? 'sem folga' : 'ok';
      return { nome: f.nome, aptos: n, treino: treino.length, titulares: n, declarados: 0, grau, texto };
    }
    /* quem a gente SABE que segura a área sozinho. Contar declaração como
       titular fazia o painel dizer "ok" para área que na real tem uma pessoa
       só, e o líder só descobria no domingo. */
    const titulares = ativos.filter(v => v.funcoes?.[f.nome] === 'titular' && confirmada(v, f.nome));
    const declarados = ativos.filter(v => v.funcoes?.[f.nome] === 'titular' && !confirmada(v, f.nome));
    const grau = aptos.length <= 1 ? 'critico'
      : titulares.length === 0 ? 'critico'
      : aptos.length === 2 || titulares.length === 1 ? 'atencao' : 'ok';
    const texto = aptos.length === 0 ? 'ninguém sabe fazer'
      : aptos.length === 1 ? 'uma pessoa só'
      : titulares.length === 0 ? (declarados.length ? 'ninguém conferido: só o que se declararam' : 'sem titular')
      : titulares.length === 1 ? 'um titular só'
      : aptos.length === 2 ? 'sem folga' : 'ok';
    return {
      nome: f.nome, aptos: aptos.length, treino: treino.length,
      titulares: titulares.length, declarados: declarados.length, grau, texto,
    };
  });
  const pessoas = S.voluntarios.map(v => ({
    id: v.id, nome: v.nome, ativo: v.ativo,
    carga: cargaJanela(S, v.id, ref, S.config.janelaCarga),
    furos: furosJanela(S, v.id, ref, S.config.janelaCarga),
    parado: diasDesdeUltima(S, v.id, ref),
    funcoes: Object.keys(v.funcoes || {}),
  })).sort((a, b) => b.carga - a.carga || porNome(a, b));
  return { funcoes, pessoas };
}
