'use client';
/* O PAINEL DA PÁGINA DE LINKS · 05/12/2026 (migração 124)

   guiaservir.com/demandas/admin/links. Na Administração das Demandas, como o
   da Virada e o do Follow Camp: a mesma porta e só a administração (o banco
   recusa de novo, SO_ADMIN).

   O que faz, sem mexer em código: criar link ou evento, editar texto,
   endereço, grupo, ícone e importância, tirar do ar e pôr de volta, agendar
   entrada e saída, fixar no topo (com a identidade de uma campanha),
   destacar em dias e horários, reordenar dentro do grupo, e ver as métricas
   (visitas, cliques, CTR, origem, campanha, inscrições que vieram da bio).

   Os links do código (lib/links/padrao.ts) aparecem aqui também: editar um
   deles grava só a diferença (lib/links/itens.ts, diferenca), e "Voltar ao
   original" apaga a diferença. Depois de cada mudança o painel avisa a
   página (/api/links/revalidar), que mostra na hora. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Aviso, Cabecalho, Campo, Copiar, Esqueleto, Kpi, Kpis, Opcoes, Pill, Secao, Vazio } from '@/components/demandas/Ui';
import { ITENS_PADRAO } from '@/lib/links/padrao';
import { GRUPOS, ICONES, LIMITES, TEMAS, diferenca, enderecoValido, itensDoPainel, ordemDoGrupo, type NoPainel } from '@/lib/links/itens';
import { limparRotulo } from '@/lib/links/cliques';
import { motivoOculto } from '@/lib/links/janelas';
import { partesSP } from '@/lib/links/tempo';
import type { Grupo, Icone, Item, Janela, Tema } from '@/lib/links/tipos';
import { avisarPagina, lerMetricas, lerPainel, mudarVisibilidade, ordenarGrupo, salvarItem, type DadosDoPainel, type Metricas } from '@/lib/links/painel-api';
import s from './painel.module.css';

const PAGINA = 'https://guiachurch.com/links';
const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ORIGENS: Record<string, string> = {
  instagram: 'Instagram', whatsapp: 'WhatsApp', facebook: 'Facebook', youtube: 'YouTube', google: 'Google',
  site: 'Os sites da GUIA', direto: 'Direto (sem origem)', outro: 'Outros sites',
};
const nomeDaOrigem = (o: string) => ORIGENS[o] ?? o;

function mensagemDeErro(erro: string | undefined, regra?: string): string {
  switch (erro) {
    case 'SEM_SISTEMA': return 'O banco ainda não tem o painel dos links (falta a migração 124).';
    case 'SEM_ACESSO': return 'Não deu para saber quem é você. Entre de novo pelo seu link pessoal.';
    case 'SO_ADMIN': return 'Só a administração mexe na página de links.';
    case 'ENDERECO_INVALIDO': return 'O endereço precisa começar com https:// ou ser uma página do site (/virada).';
    case 'TITULO_INVALIDO': return 'O título precisa ter de 1 a 60 letras.';
    case 'ID_INVALIDO': return 'Esse link tem um identificador inválido.';
    default: return regra ? `Não deu certo: ${regra}` : 'Não deu certo. Tente de novo em instantes.';
  }
}

/* ---------------------------------------------------------- datas em Brasília */
function paraCampo(iso: string | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const p = partesSP(new Date(t));
  const d = (n: number) => String(n).padStart(2, '0');
  return `${p.ano}-${d(p.mes)}-${d(p.dia)}T${d(p.hora)}:${d(p.minuto)}`;
}
function doCampo(v: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return undefined;
  const t = Date.parse(`${v}:00-03:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
}
function dataCurta(iso: string | undefined): string {
  if (!iso) return '';
  const p = partesSP(new Date(iso));
  const hora = p.minuto ? `${p.hora}h${String(p.minuto).padStart(2, '0')}` : `${p.hora}h`;
  return `${String(p.dia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}, ${hora}`;
}

/* ---------------------------------------------------------- o formulário */
type Regra = 'nenhuma' | 'destacar' | 'so-nesse-horario';
type Form = {
  titulo: string; apoio: string; href: string; grupo: Grupo; icone: Icone; prioridade: string;
  ativo: boolean; fixado: boolean; tema: Tema; imagem: string; publicarEm: string; expirarEm: string;
  ehEvento: boolean; inicio: string; fim: string; local: string; inscricao: boolean; rotulo: string;
  regra: Regra; dias: number[]; de: string; ate: string;
};
type Edicao = { modo: 'novo' | 'editar'; id: string; base: Item | null; form: Form };

function formDoItem(i: Item | null, grupo: Grupo = 'participe'): Form {
  const j: Janela | undefined = i?.janela ?? i?.janelaDestaque;
  return {
    titulo: i?.titulo ?? '', apoio: i?.apoio ?? '', href: i?.href ?? '', grupo: i?.grupo ?? grupo,
    icone: i?.icone ?? (i?.evento ? 'evento' : 'link'), prioridade: String(i?.prioridade ?? 50),
    ativo: i?.ativo !== false, fixado: i?.fixado === true, tema: i?.tema ?? 'casa', imagem: i?.imagem ?? '',
    publicarEm: paraCampo(i?.publicarEm), expirarEm: paraCampo(i?.expirarEm),
    ehEvento: !!i?.evento, inicio: paraCampo(i?.evento?.inicio), fim: paraCampo(i?.evento?.fim),
    local: i?.evento?.local ?? '', inscricao: i?.evento?.inscricao === true, rotulo: i?.evento?.rotulo ?? '',
    regra: i?.janela ? 'so-nesse-horario' : i?.janelaDestaque ? 'destacar' : 'nenhuma',
    dias: j?.dias ?? [], de: j?.de ?? '', ate: j?.ate ?? '',
  };
}

/** "guiachurch.com/virada" vira https; "/virada" fica como está */
function enderecoDoCampo(v: string): string {
  const t = v.trim();
  if (!t || t.startsWith('/') || /^[a-z]+:/i.test(t)) return t;
  return `https://${t}`;
}

/** O link que o formulário descreve, ou o que falta em cada campo. */
function itemDoForm(id: string, f: Form, base: Item | null): { item: Item | null; falta: Partial<Record<keyof Form, string>> } {
  const falta: Partial<Record<keyof Form, string>> = {};
  const titulo = f.titulo.replace(/\s+/g, ' ').trim();
  if (!titulo) falta.titulo = 'Escreva o título.';
  else if (titulo.length > LIMITES.titulo) falta.titulo = `No máximo ${LIMITES.titulo} letras.`;
  const apoio = f.apoio.replace(/\s+/g, ' ').trim();
  if (apoio.length > LIMITES.apoio) falta.apoio = `No máximo ${LIMITES.apoio} letras.`;
  const href = enderecoValido(enderecoDoCampo(f.href));
  if (!f.href.trim()) falta.href = 'Para onde o link leva?';
  else if (!href) falta.href = 'Use https://… ou uma página do site, como /virada.';
  const imagem = f.imagem.trim() ? enderecoValido(enderecoDoCampo(f.imagem)) : undefined;
  if (f.imagem.trim() && !imagem) falta.imagem = 'Use https://… ou uma imagem do site (/site/…).';
  const prioridade = Number(f.prioridade);
  if (!Number.isInteger(prioridade) || prioridade < 0 || prioridade > 100) falta.prioridade = 'De 0 a 100.';
  const publicarEm = f.publicarEm ? doCampo(f.publicarEm) : undefined;
  const expirarEm = f.expirarEm ? doCampo(f.expirarEm) : undefined;
  if (publicarEm && expirarEm && Date.parse(expirarEm) <= Date.parse(publicarEm)) falta.expirarEm = 'Tem de ser depois da entrada.';
  let evento: Item['evento'];
  if (f.ehEvento) {
    const inicio = doCampo(f.inicio);
    const fim = f.fim ? doCampo(f.fim) : undefined;
    if (!inicio) falta.inicio = 'Quando começa?';
    if (inicio && fim && Date.parse(fim) <= Date.parse(inicio)) falta.fim = 'Tem de ser depois do começo.';
    const local = f.local.replace(/\s+/g, ' ').trim();
    const rotulo = f.rotulo.replace(/\s+/g, ' ').trim();
    if (local.length > LIMITES.local) falta.local = `No máximo ${LIMITES.local} letras.`;
    if (rotulo.length > LIMITES.rotulo) falta.rotulo = `No máximo ${LIMITES.rotulo} letras.`;
    if (inicio) evento = { inicio, ...(fim ? { fim } : {}), ...(local ? { local } : {}), ...(f.inscricao ? { inscricao: true } : {}), ...(rotulo ? { rotulo } : {}) };
  }
  let janela: Janela | undefined;
  if (f.regra !== 'nenhuma') {
    if (!f.dias.length && !f.de && !f.ate) falta.dias = 'Escolha pelo menos um dia ou um horário.';
    else janela = { ...(f.dias.length ? { dias: [...f.dias].sort((a, b) => a - b) } : {}), ...(f.de ? { de: f.de } : {}), ...(f.ate ? { ate: f.ate } : {}) };
  }
  if (Object.keys(falta).length || !href) return { item: null, falta };
  const item: Item = {
    ...(base ?? {}),
    id,
    tipo: evento ? 'evento' : 'link',
    grupo: f.grupo,
    titulo,
    href,
    prioridade,
    icone: f.icone,
  };
  const opcional = (k: keyof Item, v: unknown) => {
    if (v === undefined || v === '' || v === false) delete (item as Record<string, unknown>)[k];
    else (item as Record<string, unknown>)[k] = v;
  };
  opcional('apoio', apoio || undefined);
  opcional('imagem', imagem);
  opcional('publicarEm', publicarEm);
  opcional('expirarEm', expirarEm);
  opcional('evento', evento);
  opcional('fixado', f.fixado || undefined);
  opcional('tema', f.fixado && f.tema !== 'casa' ? f.tema : undefined);
  opcional('janela', f.regra === 'so-nesse-horario' ? janela : undefined);
  opcional('janelaDestaque', f.regra === 'destacar' ? janela : undefined);
  if (f.ativo) delete item.ativo;
  else item.ativo = false;
  /* o que só o código sabe fazer (subir em momentos da semana) fica como estava */
  if (base?.momentos) item.momentos = base.momentos;
  delete item.ordem;
  return { item, falta };
}

/** o que vai para o banco: tudo, num link novo; só a diferença, num link do código */
function dadosParaSalvar(item: Item, base: Item | null): Record<string, unknown> {
  if (base) return diferenca(base, item);
  const { id: _id, ordem: _o, momentos: _m, ...resto } = item;
  return resto as Record<string, unknown>;
}

function idNovo(titulo: string, usados: Set<string>): string {
  const raiz = (limparRotulo(titulo) ?? 'link').slice(0, 40).replace(/-+$/, '') || 'link';
  let id = raiz;
  for (let n = 2; usados.has(id); n++) id = `${raiz}-${n}`;
  return id;
}

/* ---------------------------------------------------------- a situação de cada link */
function situacao(x: NoPainel, agora: Date): { rot: string; tom?: 'ok' | 'warn' | 'bad' | 'info' }[] {
  const saida: { rot: string; tom?: 'ok' | 'warn' | 'bad' | 'info' }[] = [];
  if (x.incompleto) saida.push({ rot: 'Incompleto', tom: 'bad' });
  if (x.oculto) saida.push({ rot: 'Oculto', tom: 'warn' });
  else {
    const motivo = motivoOculto(x.item, agora);
    if (motivo === 'inativo') saida.push({ rot: 'Fora do ar', tom: 'warn' });
    else if (motivo === 'antes-de-publicar') saida.push({ rot: `Entra ${dataCurta(x.item.publicarEm)}`, tom: 'info' });
    else if (motivo === 'expirado' || motivo === 'evento-encerrado') saida.push({ rot: 'Já passou', tom: 'warn' });
    else if (motivo === 'fora-da-janela') saida.push({ rot: 'Fora do horário', tom: 'info' });
    else saida.push({ rot: 'No ar', tom: 'ok' });
  }
  if (x.item.fixado) saida.push({ rot: x.item.tema && x.item.tema !== 'casa' ? 'Fixado, com identidade' : 'Fixado no topo' });
  if (x.item.evento) saida.push({ rot: x.item.evento.rotulo ?? dataCurta(x.item.evento.inicio) });
  if (x.item.expirarEm && !x.oculto) saida.push({ rot: `Sai ${dataCurta(x.item.expirarEm)}` });
  if (x.origem === 'editado') saida.push({ rot: 'Editado' });
  if (x.origem === 'novo') saida.push({ rot: 'Criado no painel' });
  return saida;
}

export default function PainelLinks() {
  const [dados, setDados] = useState<DadosDoPainel | null>(null);
  const [met, setMet] = useState<Metricas | null>(null);
  const [dias, setDias] = useState<'7' | '30' | '90'>('30');
  const [erro, setErro] = useState('');
  const [feito, setFeito] = useState('');
  const [indo, setIndo] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [falta, setFalta] = useState<Partial<Record<keyof Form, string>>>({});
  const [camp, setCamp] = useState({ origem: '', campanha: '' });
  /* o formulário mora no alto: quem toca em Editar lá embaixo é levado até ele, com o título em foco */
  const formulario = useRef<HTMLDivElement>(null);
  const [aberturas, setAberturas] = useState(0);
  useEffect(() => {
    if (!aberturas || !formulario.current) return;
    formulario.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formulario.current.querySelector<HTMLInputElement>('input[type="text"]')?.focus({ preventScroll: true });
  }, [aberturas]);

  const carregar = useCallback(async () => {
    const r = await lerPainel();
    if (!r.ok) { setErro(mensagemDeErro(r.erro, 'regra' in r ? (r as { regra?: string }).regra : undefined)); return; }
    setErro('');
    setDados(r as unknown as DadosDoPainel);
  }, []);
  const carregarMetricas = useCallback(async (d: string) => {
    const r = await lerMetricas(Number(d));
    if (r.ok) setMet(r as unknown as Metricas);
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => { void carregarMetricas(dias); }, [dias, carregarMetricas]);

  const agora = new Date();
  const lista = useMemo(() => (dados ? itensDoPainel(ITENS_PADRAO, dados.itens) : []), [dados]);
  const grupos = useMemo(() => GRUPOS.map((g) => ({ ...g, itens: lista.filter((x) => x.item.grupo === g.id).sort((a, b) => ordemDoGrupo(a.item, b.item)) })), [lista]);
  const cliquesDe = useMemo(() => new Map((met?.porLink ?? []).map((l) => [l.id, l.cliques])), [met]);
  const tituloDe = useMemo(() => {
    const m = new Map(lista.map((x) => [x.item.id, x.item.titulo]));
    for (const [id, t] of Object.entries({ 'ao-vivo': 'Assistir ao vivo', transmissao: 'Transmissão marcada', pregacao: 'A última mensagem', avisar: 'Avisar que vou', instagram: 'Instagram', youtube: 'YouTube', whatsapp: 'WhatsApp' })) if (!m.has(id)) m.set(id, t);
    return m;
  }, [lista]);

  async function depois(promessa: Promise<{ ok: boolean; erro?: string }>, msg: string) {
    const r = await promessa;
    if (!r.ok) { setErro(mensagemDeErro(r.erro, 'regra' in r ? (r as { regra?: string }).regra : undefined)); setIndo(''); return false; }
    const avisou = await avisarPagina();
    setErro('');
    setFeito(avisou ? `${msg} A página já mostra.` : `${msg} A página mostra em até 2 minutos.`);
    await carregar();
    setIndo('');
    return true;
  }

  function abrirNovo(evento: boolean) {
    setFeito(''); setFalta({});
    setEdicao({ modo: 'novo', id: '', base: null, form: { ...formDoItem(null, evento ? 'eventos' : 'participe'), ehEvento: evento, icone: evento ? 'evento' : 'link' } });
    setAberturas((n) => n + 1);
  }
  function abrirEdicao(x: NoPainel) {
    setFeito(''); setFalta({});
    const base = ITENS_PADRAO.find((i) => i.id === x.item.id) ?? null;
    setEdicao({ modo: 'editar', id: x.item.id, base, form: formDoItem(x.item) });
    setAberturas((n) => n + 1);
  }
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!edicao) return;
    const usados = new Set(lista.map((x) => x.item.id));
    const id = edicao.modo === 'novo' ? idNovo(edicao.form.titulo, usados) : edicao.id;
    const { item, falta: f } = itemDoForm(id, edicao.form, edicao.base);
    setFalta(f);
    if (!item) { setErro('Confira os campos marcados.'); return; }
    setIndo('salvar');
    const ok = await depois(salvarItem(id, dadosParaSalvar(item, edicao.base)), edicao.modo === 'novo' ? `"${item.titulo}" entrou.` : `"${item.titulo}" salvo.`);
    if (ok) setEdicao(null);
  }
  async function visibilidade(x: NoPainel, modo: 'ocultar' | 'mostrar' | 'padrao') {
    setConfirmar(''); setIndo(x.item.id);
    const msg = modo === 'ocultar' ? `"${x.item.titulo}" saiu da página.` : modo === 'mostrar' ? `"${x.item.titulo}" voltou para a página.` : `"${x.item.titulo}" voltou ao original.`;
    await depois(mudarVisibilidade(x.item.id, modo), msg);
  }
  async function mover(grupo: Grupo, id: string, passo: -1 | 1) {
    const g = grupos.find((y) => y.id === grupo);
    if (!g) return;
    const ids = g.itens.map((x) => x.item.id);
    const k = ids.indexOf(id);
    const alvo = k + passo;
    if (k < 0 || alvo < 0 || alvo >= ids.length) return;
    [ids[k], ids[alvo]] = [ids[alvo], ids[k]];
    setIndo(id);
    await depois(ordenarGrupo(ids), 'Ordem salva.');
  }

  const ctr = met && met.visitas > 0 ? `${Math.round((100 * met.cliques) / met.visitas)}%` : '—';
  const origemCamp = limparRotulo(camp.origem);
  const campanhaCamp = limparRotulo(camp.campanha);
  const linkCamp = origemCamp ? `${PAGINA}?o=${origemCamp}${campanhaCamp ? `&c=${campanhaCamp}` : ''}` : '';
  const muda = <K extends keyof Form>(k: K, v: Form[K]) => setEdicao((x) => (x ? { ...x, form: { ...x.form, [k]: v } } : x));

  return (
    <div className={s.painel}>
      <Cabecalho sobre="Página de links" titulo="guiachurch.com/links"
        meta={<span>A porta da bio do Instagram. O topo muda sozinho com a hora; aqui você muda o resto.</span>}
        acoes={<>
          <a className="dm-btn dm-peq" href={PAGINA} target="_blank" rel="noreferrer">Abrir a página</a>
          <button type="button" className="dm-btn dm-peq" onClick={() => abrirNovo(true)}>Novo evento</button>
          <button type="button" className="dm-btn dm-pri dm-peq" onClick={() => abrirNovo(false)}>Novo link</button>
        </>} />

      {erro && <Aviso tom="bad">{erro}</Aviso>}
      {feito && !erro && <Aviso tom="ok">{feito}</Aviso>}

      {edicao && (
        <div ref={formulario} className={s.ancora}>
        <Secao titulo={edicao.modo === 'novo' ? (edicao.form.ehEvento ? 'Novo evento' : 'Novo link') : `Editar: ${edicao.form.titulo || edicao.id}`}
          sub={edicao.base ? 'Este link vem do site. O que você mudar fica por cima; "Voltar ao original" desfaz.' : undefined}>
          <form className={s.form} onSubmit={salvar} noValidate>
            <Campo rot="Título" falta={falta.titulo} ajuda={`${edicao.form.titulo.length} de ${LIMITES.titulo}`}>
              <input type="text" value={edicao.form.titulo} maxLength={LIMITES.titulo + 10} onChange={(e) => muda('titulo', e.target.value)} />
            </Campo>
            <Campo rot="Linha de apoio (opcional)" falta={falta.apoio}>
              <input type="text" value={edicao.form.apoio} maxLength={LIMITES.apoio + 10} onChange={(e) => muda('apoio', e.target.value)} />
            </Campo>
            <Campo rot="Para onde leva" falta={falta.href} ajuda="Uma página do site (/virada) ou um endereço https://">
              <input type="text" inputMode="url" value={edicao.form.href} spellCheck={false} autoCapitalize="off" onChange={(e) => muda('href', e.target.value)} />
            </Campo>
            <div className={s.trio}>
              <Campo rot="Grupo">
                <select value={edicao.form.grupo} onChange={(e) => muda('grupo', e.target.value as Grupo)}>
                  {GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                </select>
              </Campo>
              <Campo rot="Ícone">
                <select value={edicao.form.icone} onChange={(e) => muda('icone', e.target.value as Icone)}>
                  {ICONES.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
                </select>
              </Campo>
              <Campo rot="Importância" falta={falta.prioridade} ajuda="60 ou mais vira destaque" classe="dm-numero">
                <input type="number" inputMode="numeric" min={0} max={100} value={edicao.form.prioridade} onChange={(e) => muda('prioridade', e.target.value)} />
              </Campo>
            </div>

            <fieldset className={s.grupoCampos}>
              <legend>No ar</legend>
              <label className="dm-caixinha"><input type="checkbox" checked={edicao.form.ativo} onChange={(e) => muda('ativo', e.target.checked)} /> Aparece na página</label>
              <div className={s.duo}>
                <Campo rot="Entra no ar em (opcional)">
                  <input type="datetime-local" value={edicao.form.publicarEm} onChange={(e) => muda('publicarEm', e.target.value)} />
                </Campo>
                <Campo rot="Sai do ar em (opcional)" falta={falta.expirarEm}>
                  <input type="datetime-local" value={edicao.form.expirarEm} onChange={(e) => muda('expirarEm', e.target.value)} />
                </Campo>
              </div>
              <label className="dm-caixinha"><input type="checkbox" checked={edicao.form.fixado} onChange={(e) => muda('fixado', e.target.checked)} /> Fixar no topo (campanha)</label>
              {edicao.form.fixado && (
                <div className={s.duo}>
                  <Campo rot="Identidade da página enquanto estiver fixado">
                    <select value={edicao.form.tema} onChange={(e) => muda('tema', e.target.value as Tema)}>
                      {TEMAS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                    </select>
                  </Campo>
                  <Campo rot="Imagem do topo (opcional)" falta={falta.imagem} ajuda="Só para link que não é evento. https://… ou /site/…">
                    <input type="text" inputMode="url" value={edicao.form.imagem} spellCheck={false} autoCapitalize="off" onChange={(e) => muda('imagem', e.target.value)} />
                  </Campo>
                </div>
              )}
            </fieldset>

            <fieldset className={s.grupoCampos}>
              <legend>Evento</legend>
              <label className="dm-caixinha"><input type="checkbox" checked={edicao.form.ehEvento} onChange={(e) => muda('ehEvento', e.target.checked)} /> Tem data (some sozinho quando acaba)</label>
              {edicao.form.ehEvento && (
                <>
                  <div className={s.duo}>
                    <Campo rot="Começa" falta={falta.inicio}>
                      <input type="datetime-local" value={edicao.form.inicio} onChange={(e) => muda('inicio', e.target.value)} />
                    </Campo>
                    <Campo rot="Termina (opcional)" falta={falta.fim} ajuda="Sem fim: some 3 horas depois do começo">
                      <input type="datetime-local" value={edicao.form.fim} onChange={(e) => muda('fim', e.target.value)} />
                    </Campo>
                  </div>
                  <div className={s.duo}>
                    <Campo rot="Local (opcional)" falta={falta.local}>
                      <input type="text" value={edicao.form.local} onChange={(e) => muda('local', e.target.value)} />
                    </Campo>
                    <Campo rot="Data escrita (opcional)" falta={falta.rotulo} ajuda='Para vários dias: "05 a 10 de fevereiro"'>
                      <input type="text" value={edicao.form.rotulo} onChange={(e) => muda('rotulo', e.target.value)} />
                    </Campo>
                  </div>
                  <label className="dm-caixinha"><input type="checkbox" checked={edicao.form.inscricao} onChange={(e) => muda('inscricao', e.target.checked)} /> Tem inscrição (o botão vira &quot;Garantir minha vaga&quot;)</label>
                </>
              )}
            </fieldset>

            <fieldset className={s.grupoCampos}>
              <legend>Regra de horário</legend>
              <Opcoes rot="Regra de horário" valor={edicao.form.regra} aoMudar={(v) => muda('regra', v)}
                opcoes={[{ v: 'nenhuma', rot: 'Nenhuma' }, { v: 'destacar', rot: 'Destacar' }, { v: 'so-nesse-horario', rot: 'Só aparece' }]} />
              {edicao.form.regra !== 'nenhuma' && (
                <>
                  <p className={s.dica}>{edicao.form.regra === 'destacar' ? 'Sobe para os destaques nestes dias e horários.' : 'Fica fora da página fora destes dias e horários.'}</p>
                  <div className={s.dias} role="group" aria-label="Dias da semana">
                    {DIAS_DA_SEMANA.map((d, k) => (
                      <label key={d} className="dm-caixinha">
                        <input type="checkbox" checked={edicao.form.dias.includes(k)}
                          onChange={(e) => muda('dias', e.target.checked ? [...edicao.form.dias, k] : edicao.form.dias.filter((x) => x !== k))} /> {d}
                      </label>
                    ))}
                  </div>
                  {falta.dias && <small className="dm-erro-campo">{falta.dias}</small>}
                  <div className={s.duo}>
                    <Campo rot="Das (opcional)"><input type="time" value={edicao.form.de} onChange={(e) => muda('de', e.target.value)} /></Campo>
                    <Campo rot="Até (opcional)"><input type="time" value={edicao.form.ate} onChange={(e) => muda('ate', e.target.value)} /></Campo>
                  </div>
                </>
              )}
            </fieldset>

            <div className={s.fimForm}>
              <button type="button" className="dm-btn" onClick={() => { setEdicao(null); setFalta({}); }}>Cancelar</button>
              <button type="submit" className="dm-btn dm-pri" disabled={indo === 'salvar'}>{indo === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        </Secao>
        </div>
      )}

      {!dados ? (erro ? null : <Esqueleto linhas={6} oQue="Carregando os links" />) : (
        <>
          <Kpis rot="A página em números" colunas={4}>
            <Kpi rot="Visitas" valor={met ? met.visitas : '—'} sub={`últimos ${dias} dias`} destaque />
            <Kpi rot="Cliques" valor={met ? met.cliques : '—'} sub="em qualquer link" />
            <Kpi rot="Cliques por visita" valor={ctr} sub="CTR" />
            <Kpi rot="Inscrições pela bio" valor={met ? met.conversoes : '—'} sub="reservas da Virada" />
          </Kpis>
          <div className={s.periodo}>
            <Opcoes rot="Período das métricas" valor={dias} aoMudar={setDias} opcoes={[{ v: '7', rot: '7 dias' }, { v: '30', rot: '30 dias' }, { v: '90', rot: '90 dias' }]} />
          </div>

          {grupos.map((g) => (
            <Secao key={g.id} titulo={g.nome} n={g.itens.filter((x) => !x.oculto).length}>
              {!g.itens.length ? <Vazio titulo="Nenhum link neste grupo" /> : (
                <ul className={s.lista}>
                  {g.itens.map((x, k) => (
                    <li key={x.item.id} className={s.linha} data-oculto={x.oculto || x.item.ativo === false ? '' : undefined}>
                      <div className={s.texto}>
                        <span className={s.titulo}>{x.item.titulo}</span>
                        {x.item.apoio && <small className={s.sub}>{x.item.apoio}</small>}
                        <span className={s.etiquetas}>
                          {situacao(x, agora).map((e) => <Pill key={e.rot} tom={e.tom}>{e.rot}</Pill>)}
                          <span className={s.cliques}>{cliquesDe.get(x.item.id) ?? 0} clique{(cliquesDe.get(x.item.id) ?? 0) === 1 ? '' : 's'}</span>
                        </span>
                        {x.avisos.length > 0 && <small className={s.aviso}>Ignorado: {x.avisos.join(', ')}</small>}
                      </div>
                      <div className={s.acoes}>
                        <button type="button" className="dm-btn dm-txt dm-peq" aria-label={`Subir ${x.item.titulo}`} disabled={k === 0 || !!indo} onClick={() => mover(g.id, x.item.id, -1)}>↑</button>
                        <button type="button" className="dm-btn dm-txt dm-peq" aria-label={`Descer ${x.item.titulo}`} disabled={k === g.itens.length - 1 || !!indo} onClick={() => mover(g.id, x.item.id, 1)}>↓</button>
                        <button type="button" className="dm-btn dm-peq" disabled={!!indo} onClick={() => abrirEdicao(x)}>Editar</button>
                        {x.oculto ? (
                          <button type="button" className="dm-btn dm-peq" disabled={!!indo} onClick={() => visibilidade(x, 'mostrar')}>Mostrar</button>
                        ) : (
                          <button type="button" className="dm-btn dm-txt dm-peq" disabled={!!indo} onClick={() => visibilidade(x, 'ocultar')}>Ocultar</button>
                        )}
                        {x.origem === 'editado' && (confirmar === x.item.id ? (
                          <button type="button" className="dm-btn dm-txt dm-peq dm-perigo" disabled={!!indo} onClick={() => visibilidade(x, 'padrao')}>Confirmar</button>
                        ) : (
                          <button type="button" className="dm-btn dm-txt dm-peq" disabled={!!indo} onClick={() => setConfirmar(x.item.id)}>Voltar ao original</button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          ))}

          <Secao titulo="Cliques por link" sub={`Últimos ${dias} dias. Os botões do topo (ao vivo, a mensagem, avisar que vou) também contam.`}>
            {!met?.porLink.length ? <Vazio titulo="Nenhum clique ainda" /> : (
              <div className="dm-tabela">
                <table className={`dm-tab ${s.tab}`}>
                  <thead><tr><th>Link</th><th className={s.num}>Cliques</th><th className={s.num}>Por visita</th></tr></thead>
                  <tbody>
                    {met.porLink.map((l) => (
                      <tr key={l.id}><td>{tituloDe.get(l.id) ?? l.id}</td><td className={s.num}>{l.cliques}</td>
                        <td className={s.num}>{met.visitas ? `${Math.round((100 * l.cliques) / met.visitas)}%` : '—'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>

          <Secao titulo="De onde vêm" sub="Instagram e Facebook são reconhecidos pelo navegador do próprio app. Para os outros, use o link com origem, logo abaixo.">
            {!met?.porOrigem.length ? <Vazio titulo="Nenhuma visita ainda" /> : (
              <div className="dm-tabela">
                <table className={`dm-tab ${s.tab}`}>
                  <thead><tr><th>Origem</th><th className={s.num}>Visitas</th><th className={s.num}>Cliques</th></tr></thead>
                  <tbody>
                    {met.porOrigem.map((o) => <tr key={o.origem}><td>{nomeDaOrigem(o.origem)}</td><td className={s.num}>{o.visitas}</td><td className={s.num}>{o.cliques}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>

          <Secao titulo="Link com origem e campanha" sub="Para stories, WhatsApp, QR ou anúncio: a métrica separa cada um.">
            <div className={s.duo}>
              <Campo rot="Origem" ajuda="ex.: stories, whatsapp, qr">
                <input type="text" value={camp.origem} onChange={(e) => setCamp((c) => ({ ...c, origem: e.target.value }))} />
              </Campo>
              <Campo rot="Campanha (opcional)" ajuda="ex.: virada, natal">
                <input type="text" value={camp.campanha} onChange={(e) => setCamp((c) => ({ ...c, campanha: e.target.value }))} />
              </Campo>
            </div>
            {linkCamp && <p className={s.linkCamp}><code>{linkCamp}</code> <Copiar texto={linkCamp} /></p>}
            {!!met?.porCampanha.length && (
              <div className="dm-tabela">
                <table className={`dm-tab ${s.tab}`}>
                  <thead><tr><th>Campanha</th><th className={s.num}>Visitas</th><th className={s.num}>Cliques</th><th className={s.num}>Inscrições</th></tr></thead>
                  <tbody>
                    {met.porCampanha.map((c) => <tr key={c.campanha}><td>{c.campanha}</td><td className={s.num}>{c.visitas}</td><td className={s.num}>{c.cliques}</td><td className={s.num}>{c.conversoes}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>

          {!!met?.porDia.length && (
            <Secao titulo="Dia a dia">
              <div className="dm-tabela">
                <table className={`dm-tab ${s.tab}`}>
                  <thead><tr><th>Dia</th><th className={s.num}>Visitas</th><th className={s.num}>Cliques</th></tr></thead>
                  <tbody>
                    {[...met.porDia].reverse().map((d) => <tr key={d.dia}><td>{d.dia.split('-').reverse().join('/')}</td><td className={s.num}>{d.visitas}</td><td className={s.num}>{d.cliques}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </Secao>
          )}

          {!!dados.historico.length && (
            <Secao titulo="Últimas mudanças">
              <ul className={s.historico}>
                {dados.historico.slice(0, 10).map((h) => (
                  <li key={h.id}><span>{dataCurta(h.em)}</span> {h.por ?? 'alguém'} {ACOES[h.acao] ?? h.acao} <b>{tituloDe.get(h.item_id) ?? h.item_id}</b></li>
                ))}
              </ul>
            </Secao>
          )}
        </>
      )}
    </div>
  );
}

const ACOES: Record<string, string> = {
  salvou: 'salvou', ocultou: 'ocultou', mostrou: 'mostrou de novo', 'voltou-ao-padrao': 'voltou ao original', ordenou: 'reordenou o grupo de',
};
