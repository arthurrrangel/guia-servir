'use client';
/* =============================================================================
   /followcamp/balanco — O BALANÇO DO FOLLOW CAMP PARA OS LÍDERES · 30/11/2026

   O Arthur: "Preciso conseguir separar o sistema financeiro do follow para
   saber todos os pagantes pois preciso dar acesso para os lideres desse
   balanço".

   Só leitura, e separado do painel da administração:
     · o líder entra com o e-mail (o link de acesso do Supabase, a mesma
       conta das Demandas) e o BANCO confere se o e-mail está na lista que a
       administração mantém no painel (migração 120). A tela não decide nada;
     · a tela mostra quem pagou, quanto, o que está a conferir e o que falta.
       CPF, saúde, telefone, link pessoal e comprovante nem chegam aqui: a
       função do balanço não os manda (a conferência da 120 prova isso).
   As contas moram em lib/followcamp-balanco.ts, com teste.

   30/11/2026: "Baixar Excel" (o Arthur: "fazer excel com todas as
   informações") monta no navegador um .xlsx com o resumo, cada campista, os
   pagamentos e o mês a mês, com os mesmos dados e as mesmas contas desta
   tela (lib/followcamp-balanco-planilha.ts).
   ============================================================================= */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sb } from '@/lib/supabase';
import { meuToken } from '@/lib/demandas/api';
import { sugerirEmail } from '@/lib/email';
import { aviseHumano as aviseHumanoCru } from '@/lib/erros';
import { semTravessao } from '@/lib/demandas/regras';
import { FC27 } from '@/lib/followcamp';
import { centavos, diaMes, PRAZO_DO_CARNE } from '@/lib/followcamp-carne';
import {
  linhasDoBalanco, totaisDoBalanco, noFiltro, chaveDeBusca, ROTULO_ESTADO, ROTULO_FORMA_NO_BALANCO,
  type DadosDoBalanco, type Estado, type Filtro,
} from '@/lib/followcamp-balanco';
import { Topo, TEMA_ANTES, CHAVE_TEMA } from './Minha';
import s from './pagar.module.css';
import m from './minha.module.css';
import b from './balanco.module.css';

const aviseHumano = (e: unknown, oQueFazia?: string) => semTravessao(aviseHumanoCru(e, oQueFazia));
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const diaBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function quando(iso: string): string {
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso));
  const v = (t: string) => p.find(x => x.type === t)?.value ?? '';
  return `${v('day')}/${v('month')} às ${v('hour')}h${v('minute')}`;
}

const TOM: Record<Estado, 'ok' | 'aviso' | 'ruim' | 'neutro'> = {
  pago: 'ok', pagando: 'aviso', nada: 'neutro', vencido: 'ruim', sem_valor: 'neutro',
};

type Fase =
  | { tipo: 'abrindo' }
  | { tipo: 'entrar' }
  | { tipo: 'sem_acesso'; email: string }
  | { tipo: 'fora'; motivo: string }
  | { tipo: 'ok'; dados: DadosDoBalanco; comSessao: boolean };

type Resposta = ({ ok: true } & DadosDoBalanco) | { ok: false; erro: string };

export default function Balanco() {
  const [tema, setTema] = useState<'claro' | 'escuro' | null>(null);
  const [sistemaEscuro, setSistemaEscuro] = useState(false);
  const [fase, setFase] = useState<Fase>({ tipo: 'abrindo' });
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [recado, setRecado] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [baixando, setBaixando] = useState(false);
  const [erroExcel, setErroExcel] = useState('');
  const pedido = useRef(0);

  useEffect(() => {
    try {
      const t = localStorage.getItem(CHAVE_TEMA);
      if (t === 'dark' || t === 'light') setTema(t === 'dark' ? 'escuro' : 'claro');
    } catch { /* ok */ }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSistemaEscuro(mq.matches);
    const f = (e: MediaQueryListEvent) => setSistemaEscuro(e.matches);
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, []);
  const escuro = tema ? tema === 'escuro' : sistemaEscuro;
  function trocarTema() {
    const novo = escuro ? 'claro' : 'escuro';
    setTema(novo);
    try { localStorage.setItem(CHAVE_TEMA, novo === 'escuro' ? 'dark' : 'light'); } catch { /* ok */ }
  }

  /* quem decide é o banco: sem login, fora da lista ou o balanço */
  const carregar = useCallback(async () => {
    const meu = ++pedido.current;
    const c = sb();
    if (!c) { setFase({ tipo: 'fora', motivo: 'O sistema está fora do ar agora.' }); return; }
    let email: string | null = null;
    let comSessao = false;
    try {
      const { data } = await c.auth.getSession();
      comSessao = !!data.session;
      email = data.session?.user?.email ?? null;
    } catch { /* sem sessão */ }
    /* a administração também entra pelo link pessoal das Demandas */
    const token = meuToken();
    if (!comSessao && !token) { if (meu === pedido.current) setFase({ tipo: 'entrar' }); return; }
    const { data, error } = await c.rpc('fc27_balanco', { p_token: token });
    if (meu !== pedido.current) return;
    const r = data as Resposta | null;
    if (error || !r) {
      setFase({ tipo: 'fora', motivo: 'Não consegui abrir o balanço agora. Confira a internet e tente de novo.' });
      return;
    }
    if (r.ok) setFase({ tipo: 'ok', dados: { eu: r.eu, agora: r.agora, fichas: r.fichas || [], pagamentos: r.pagamentos || [] }, comSessao });
    else if (r.erro === 'SEM_ACESSO') setFase({ tipo: 'sem_acesso', email: email ?? '' });
    else setFase({ tipo: 'entrar' });
  }, []);

  useEffect(() => {
    void carregar();
    const c = sb();
    /* o link do e-mail volta para esta página: quando a sessão chega, abre.
       Fora do callback, como o Supabase pede (chamar o banco de dentro dele
       pode travar a sessão) */
    const sub = c?.auth.onAuthStateChange(ev => {
      if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') setTimeout(() => void carregar(), 0);
    });
    /* com a aba à vista, a cada dois minutos: o Pix conferido aparece sozinho */
    const i = setInterval(() => { if (document.visibilityState === 'visible') void carregar(); }, 120_000);
    return () => { sub?.data.subscription.unsubscribe(); clearInterval(i); };
  }, [carregar]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const c = sb();
    if (!c) return;
    const sug = sugerirEmail(email);
    const alvo = (sug || email).trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(alvo)) { setRecado({ tom: 'erro', texto: 'Escreva o seu e-mail inteiro.' }); return; }
    if (sug) setEmail(sug);
    setEnviando(true); setRecado(null);
    const { error } = await c.auth.signInWithOtp({
      email: alvo,
      options: { emailRedirectTo: `${window.location.origin}/followcamp/balanco` },
    });
    setEnviando(false);
    setRecado(error
      ? { tom: 'erro', texto: aviseHumano(error, 'mandar o link') }
      : { tom: 'ok', texto: `${sug ? `Corrigi o endereço para ${sug}. ` : ''}Pronto: mandamos um link para ${alvo}. Abra o e-mail (olhe também o spam ou "Outros") e toque no link. Ele vale por uma hora e serve uma vez só.` });
  }

  /* 30/11/2026: o Excel com tudo o que o balanço mostra. Monta aqui mesmo,
     com os dados da tela (lib/followcamp-balanco-planilha.ts); a planilha só
     carrega quando alguém pede */
  async function baixarExcel(d: DadosDoBalanco) {
    setBaixando(true); setErroExcel('');
    try {
      const [{ planilhaDoBalanco, nomeDoExcelDoBalanco }, { TIPO_XLSX }] = await Promise.all([
        import('@/lib/followcamp-balanco-planilha'), import('@/lib/xlsx'),
      ]);
      const bytes = planilhaDoBalanco(d);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: TIPO_XLSX }));
      const a = document.createElement('a');
      a.href = url; a.download = nomeDoExcelDoBalanco(new Date(d.agora));
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setErroExcel(aviseHumano(e, 'montar o Excel'));
    } finally {
      setBaixando(false);
    }
  }

  async function sair() {
    try { await sb()?.auth.signOut(); } catch { /* a sessão já tinha saído */ }
    setRecado(null);
    void carregar();
  }

  const dados = fase.tipo === 'ok' ? fase.dados : null;
  const linhas = useMemo(() => (dados ? linhasDoBalanco(dados) : []), [dados]);
  const t = useMemo(() => totaisDoBalanco(linhas, dados?.pagamentos ?? []), [linhas, dados]);
  const vivas = useMemo(() => new Set(linhas.map(l => l.ficha.id)), [linhas]);
  const pags = useMemo(() => [...(dados?.pagamentos ?? [])]
    .sort((x, y) => y.pago_em.localeCompare(x.pago_em) || y.criado_em.localeCompare(x.criado_em)), [dados]);

  const raiz = (filhos: React.ReactNode, sub: string) => (
    <div className={s.raiz} data-tema={tema ?? undefined} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: TEMA_ANTES }} />
      <Topo titulo="Balanço" sub={sub} escuro={escuro} trocarTema={trocarTema} />
      {filhos}
    </div>
  );

  /* ------------------------------------------------------------ portas --- */
  if (fase.tipo !== 'ok' || !dados) {
    return raiz(
      <main className={s.coluna}>
        <section className={s.painel} aria-labelledby="fc-porta">
          {fase.tipo === 'abrindo' && (
            <>
              <h2 id="fc-porta" className={m.h2}>Abrindo o balanço</h2>
              <p className={s.nota}>Um instante.</p>
            </>
          )}
          {fase.tipo === 'entrar' && (
            <form onSubmit={entrar} noValidate>
              <h2 id="fc-porta" className={m.h2}>Entrar</h2>
              <p className={s.nota}>Para os líderes do Follow. Entre com o e-mail que a administração cadastrou: mandamos um link de acesso, sem senha.</p>
              <div className={`${s.campo} ${b.busca}`}>
                <label htmlFor="fc-email">Seu e-mail</label>
                <input id="fc-email" type="email" inputMode="email" autoComplete="email" value={email}
                  aria-invalid={recado?.tom === 'erro' || undefined}
                  onChange={e => { setEmail(e.target.value); if (recado?.tom === 'erro') setRecado(null); }} />
              </div>
              <div className={s.acoes}>
                <button type="submit" className={`${s.btn} ${s.fogo}`} disabled={enviando}>{enviando ? 'Mandando…' : 'Mandar o link de acesso'}</button>
              </div>
              {recado && (recado.tom === 'ok'
                ? <p className={b.ok} role="status">{recado.texto}</p>
                : <p className={s.erro} role="alert">{recado.texto}</p>)}
            </form>
          )}
          {fase.tipo === 'sem_acesso' && (
            <>
              <h2 id="fc-porta" className={m.h2}>Sem acesso</h2>
              <p className={s.nota}>
                {fase.email ? <>O e-mail <b>{fase.email}</b> ainda não tem acesso ao balanço.</> : 'Este e-mail ainda não tem acesso ao balanço.'}
                {' '}Peça para a administração do Follow Camp incluir o seu e-mail.
              </p>
              <div className={s.acoes}>
                <button type="button" className={`${s.btn} ${s.claro}`} onClick={() => void sair()}>Entrar com outro e-mail</button>
              </div>
            </>
          )}
          {fase.tipo === 'fora' && (
            <>
              <h2 id="fc-porta" className={m.h2}>Fora do ar</h2>
              <p className={s.nota}>{fase.motivo}</p>
              <div className={s.acoes}>
                <button type="button" className={`${s.btn} ${s.claro}`} onClick={() => void carregar()}>Tentar de novo</button>
              </div>
            </>
          )}
        </section>
      </main>,
      `${FC27.nome} · para os líderes`,
    );
  }

  /* ----------------------------------------------------------- balanço --- */
  /* a barra cabe tudo: pagamento de inscrição com valor a confirmar entra no
     recebido e não no total, então a base é o maior dos dois */
  const base = Math.max(t.total, t.recebido + t.aConferir + t.falta);
  const pct = (c: number) => (base > 0 ? Math.max(0, Math.min(100, (c / base) * 100)) : 0);
  const chave = chaveDeBusca(busca);
  const vistas = linhas.filter(l => noFiltro(l, filtro) && (!chave || chaveDeBusca(l.ficha.campista).includes(chave)));
  const filtros: { f: Filtro; rot: string; n: number }[] = [
    { f: 'todos', rot: 'Todos', n: t.inscritos },
    { f: 'pagando', rot: 'Pagando', n: linhas.filter(l => noFiltro(l, 'pagando')).length },
    { f: 'pagos', rot: 'Pagos', n: t.pagos },
    { f: 'nada', rot: 'Não pagou', n: t.semPagamento },
    ...(t.vencidos > 0 ? [{ f: 'vencidos' as Filtro, rot: 'Carnê vencido', n: t.vencidos }] : []),
  ];

  return raiz(
    <>
      <main className={`${s.coluna} ${b.larga}`}>
        {/* 1 · o resumo */}
        <section className={s.painel} aria-labelledby="fc-resumo">
          <div className={m.cabeca}>
            <h2 id="fc-resumo" className={m.h2}>Resumo</h2>
            <span className={b.conta}>atualizado {quando(dados.agora)}</span>
          </div>
          <div className={b.kpis}>
            <div className={b.kpi}><span>Inscritos</span><strong>{t.inscritos}</strong><small>{t.pagantes} {t.pagantes === 1 ? 'pagante' : 'pagantes'} · {t.semPagamento} sem pagamento</small></div>
            <div className={b.kpi}><span>Recebido</span><strong>{reais(t.recebido)}</strong><small>conferido no extrato</small></div>
            <div className={b.kpi}><span>A conferir</span><strong>{reais(t.aConferir)}</strong><small>avisado, falta achar no extrato</small></div>
            {/* "Falta pagar", e não "falta receber" como no painel: o avisado já está em "A conferir" */}
            <div className={b.kpi}><span>Falta pagar</span><strong>{reais(t.falta)}</strong><small>de {reais(t.total)}</small></div>
          </div>
          <div className={b.barra} role="img"
            aria-label={`Do total de ${reais(t.total)}: ${reais(t.recebido)} recebidos, ${reais(t.aConferir)} a conferir e ${reais(t.falta)} por pagar.`}>
            <i className={b.bRecebido} style={{ width: `${pct(t.recebido)}%` }} />
            <i className={b.bConferir} style={{ width: `${pct(t.aConferir)}%` }} />
          </div>
          <ul className={b.legenda} aria-hidden="true">
            <li className={b.lRecebido}>Recebido</li>
            <li className={b.lConferir}>A conferir</li>
            <li className={b.lFalta}>Falta pagar</li>
          </ul>
          {t.semValor > 0 && <p className={s.nota}>{t.semValor === 1 ? '1 inscrição está' : `${t.semValor} inscrições estão`} com o valor a confirmar: o que já foi pago entra no recebido, mas fica fora do total e do que falta.</p>}
          {t.fora.quantos > 0 && (
            <p className={s.nota}>
              Fora da conta das inscrições: {t.fora.quantos === 1 ? '1 pagamento' : `${t.fora.quantos} pagamentos`} de desistência ou sem ficha
              ({reais(t.fora.recebido)} recebidos{t.fora.aConferir ? `, ${reais(t.fora.aConferir)} a conferir` : ''}).
            </p>
          )}
          <div className={s.acoes}>
            <button type="button" className={`${s.btn} ${s.claro}`} disabled={baixando} onClick={() => void baixarExcel(dados)}>
              {baixando ? 'Montando o Excel…' : 'Baixar Excel'}
            </button>
          </div>
          {erroExcel && <p className={s.erro} role="alert">{erroExcel}</p>}
        </section>

        {/* 2 · cada campista */}
        <section className={s.painel} aria-labelledby="fc-campistas">
          <div className={m.cabeca}>
            <h2 id="fc-campistas" className={m.h2}>Campistas</h2>
            <span className={b.conta}>{vistas.length === t.inscritos ? t.inscritos : `${vistas.length} de ${t.inscritos}`}</span>
          </div>
          <div className={`${s.campo} ${b.busca}`}>
            <label htmlFor="fc-busca">Buscar pelo nome</label>
            <input id="fc-busca" type="search" autoComplete="off" value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <div className={b.filtros} role="group" aria-label="Mostrar">
            {filtros.map(x => (
              <button key={x.f} type="button" className={b.filtro} aria-pressed={filtro === x.f} onClick={() => setFiltro(x.f)}>
                {x.rot} · {x.n}
              </button>
            ))}
          </div>
          {vistas.length === 0 ? (
            <p className={b.nada}>{busca ? 'Ninguém com esse nome aqui.' : 'Ninguém nesta lista.'}</p>
          ) : (
            <ul className={b.lista}>
              {vistas.map(l => (
                <li key={l.ficha.id}>
                  <div className={b.linhaTopo}>
                    <strong>{l.ficha.campista}</strong>
                    <span className={m.estado} data-tom={TOM[l.estado]}>{ROTULO_ESTADO[l.estado]}</span>
                  </div>
                  {/* com o valor a confirmar, o que já pagou aparece; o total não */}
                  {(l.conta.total != null || l.conta.pago + l.conta.conferindo > 0) && (
                    <div className={b.valores}>
                      <span>Recebido <b>{reais(l.conta.pago)}</b></span>
                      {l.conta.conferindo > 0 && <span>A conferir <b>{reais(l.conta.conferindo)}</b></span>}
                      {(l.conta.falta ?? 0) > 0 && <span>Falta <b>{reais(l.conta.falta ?? 0)}</b></span>}
                      {l.conta.total != null && <span>de <b>{reais(l.conta.total)}</b></span>}
                    </div>
                  )}
                  <small className={m.sub}>
                    {[
                      l.conta.carne ? `Carnê até ${diaMes(PRAZO_DO_CARNE)}` : 'À vista',
                      l.ficha.irmao ? 'desconto de irmão' : '',
                      l.ultimo ? `último pagamento em ${diaBr(l.ultimo)}` : 'nenhum pagamento ainda',
                    ].filter(Boolean).join(' · ')}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 3 · o livro dos pagamentos */}
        <section className={s.painel} aria-labelledby="fc-pagamentos">
          <div className={m.cabeca}>
            <h2 id="fc-pagamentos" className={m.h2}>Pagamentos</h2>
            <span className={b.conta}>{pags.length}</span>
          </div>
          {pags.length === 0 ? <p className={b.nada}>Nenhum pagamento ainda.</p> : (
            <ul className={m.lista}>
              {pags.map(p => (
                <li key={p.id}>
                  <div>
                    <strong>{reais(centavos(Number(p.valor)))}</strong>
                    <span className={m.sub}>
                      {diaBr(p.pago_em)} · {p.campista} · {ROTULO_FORMA_NO_BALANCO[p.forma] || p.forma}
                      {p.ficha_id && vivas.has(p.ficha_id) ? '' : ' · fora da conta (desistência ou sem ficha)'}
                    </span>
                  </div>
                  <span className={m.estado} data-tom={p.conferido ? 'ok' : 'neutro'}>{p.conferido ? 'Conferido' : 'A conferir'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className={s.nota}>
          Recebido é só o que a administração conferiu no extrato. A conferir é o que a pessoa avisou que pagou e ainda não foi achado.
          CPF, saúde, telefone e comprovante ficam só com a administração.
        </p>
      </main>
      <p className={s.rodape}>
        Você entrou como {dados.eu}.
        {fase.comSessao ? <> <button type="button" className={s.link} onClick={() => void sair()}>Sair</button></> : null}
      </p>
    </>,
    `${FC27.nome} · para os líderes`,
  );
}
