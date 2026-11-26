/* =============================================================================
   119 · O CULTO EXTRA NO DIA QUE JÁ TEM CULTO · 26/11/2026

   O Arthur: "Adicione avulsamente no sistema a escala do dia 28 para o culto
   das mulheres as 10h da manhã" e "eu quero o sistema 100% para poder
   escalar as pessoas lá". O sábado 28/11 já tem o Follow, às 19h.

   O MODELO DO APP É UM DIA POR DATA (54, 56, 61, 82b): `S.escalas` é
   chaveado pela data, e um evento na mesma data do culto ENGOLIA o culto na
   tela, no robô e no salvar (a 56 explica o estrago). Por isso o culto extra
   não entra em `S.escalas`: ele tem a própria linha em `cultos` (evento,
   ministério e hora), as próprias escalações e o próprio recado, e mora em
   `S.extras`. O dia regular continua exatamente como era.

   O QUE ELE TEM: os postos que o líder preencher (só eles entram na
   mensagem), a situação de cada um, o recado e a mensagem pronta para
   copiar. Quem está escalado vê e confirma no próprio link (`eu_dados` já
   lista por culto, com nome e hora do evento, desde a 71).

   O QUE ELE NÃO TEM, DE PROPÓSITO: sorteio, plantão e robô. Os três são do
   dia por data. O robô continua mandando só o culto regular; a mensagem do
   extra sai pelo botão de copiar ou pelo WhatsApp.
   ============================================================================= */
import type { CultoExtra, Estado, Funcao, Voluntario } from './engine';
import { fmtDia, nomeDe, saudacaoNaHora } from './engine';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaDaSemana = (data: string) => new Date(Date.parse(`${data}T00:00:00Z`)).getUTCDay();

/** Domingo e sábado (Follow) são dias de culto da igreja: evento nesses dias é
 *  culto EXTRA, com hora própria, e vive fora de `S.escalas`. */
export const ehDiaDeCulto = (data: string) => {
  const w = diaDaSemana(data);
  return w === 0 || w === 6;
};

/** "10h", "9h30". Vazio quando não tem hora. */
export const horaCurta = (inicio?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(inicio || ''));
  if (!m) return '';
  return m[2] === '00' ? `${+m[1]}h` : `${+m[1]}h${m[2]}`;
};

/** "Culto das Mulheres, sábado (28/11), 10h" */
export const tituloDoExtra = (x: Pick<CultoExtra, 'evento' | 'data' | 'inicio'>) =>
  `${x.evento}, ${DIAS[diaDaSemana(x.data)]} (${fmtDia(x.data)})${x.inicio ? `, ${horaCurta(x.inicio)}` : ''}`;

/** As funções ativas do ministério, na ordem da escala. */
export const funcoesDoExtra = (S: Estado): Funcao[] =>
  S.funcoes.filter(f => f.ativa !== false).slice().sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

/** Os postos preenchidos: é isso que vai na mensagem. */
export const postosPreenchidos = (S: Estado, x: CultoExtra) =>
  funcoesDoExtra(S).filter(f => !!x.slots[f.nome]?.vid);

/** Quem pode entrar num posto do extra: quem tem a função e está ativo. Quem
 *  avisou que não pode na data fica de fora (o banco recusaria: `fn_indisponivel`). */
export function candidatosDoExtra(S: Estado, x: CultoExtra, funcao: string) {
  const noDiaRegular = new Map<string, string>();
  for (const [fn, sl] of Object.entries(S.escalas[x.data]?.slots || {})) {
    if (sl?.vid) noDiaRegular.set(sl.vid, fn);
  }
  const noExtra = new Map<string, string>();
  for (const [fn, sl] of Object.entries(x.slots)) {
    if (sl?.vid && fn !== funcao) noExtra.set(sl.vid, fn);
  }
  return S.voluntarios
    .filter((v: Voluntario) => v.ativo !== false && !!v.funcoes?.[funcao])
    .filter(v => !(v.indisponivel || []).includes(x.data) || x.slots[funcao]?.vid === v.id)
    .map(v => ({
      id: v.id, nome: v.nome,
      pode: (v.disponivel || []).includes(x.data),
      naRegular: noDiaRegular.get(v.id) || null,
      noExtra: noExtra.get(v.id) || null,
    }))
    .sort((a, b) => (Number(b.pode) - Number(a.pode)) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** A mensagem do grupo para o culto extra. Só os postos preenchidos. */
export function msgDoExtra(S: Estado, x: CultoExtra, opts: { link?: string; agora?: Date } = {}) {
  const L: string[] = [saudacaoNaHora(S.config.saudacao, opts.agora), `Escala do ${tituloDoExtra(x)}`, ''];
  for (const f of postosPreenchidos(S, x)) {
    const sl = x.slots[f.nome]!;
    L.push(f.nome);
    if (sl.status === 'confirmado') L.push(`${nomeDe(S, sl.vid!)} (confirmou)`);
    else if (sl.status === 'recusado' || sl.status === 'furou') L.push('*** PRECISO DE ALGUÉM ***');
    else L.push(`${nomeDe(S, sl.vid!)} (falta confirmar)`);
    L.push('');
  }
  if ((x.obs || '').trim()) { L.push(x.obs.trim()); L.push(''); }
  if (opts.link) L.push(`Confirma por aqui: ${opts.link}`);
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
