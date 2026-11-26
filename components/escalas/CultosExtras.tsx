'use client';
/* =============================================================================
   119 · OS CULTOS EXTRAS NA TELA DA ESCALA · 26/11/2026

   Um culto a mais num dia que já tem culto (o Culto das Mulheres, sábado às
   10h, no dia do Follow). Ele não entra na lista dos dias, que é um dia por
   data (lib/culto-extra.ts explica): aparece aqui, logo abaixo dos próximos
   cultos, com escala própria.

   Posto a posto, como o líder pensa: escolhe quem faz cada posto que vai
   existir nesse culto, marca a situação, escreve o recado e manda a
   mensagem. Só os postos com alguém entram na mensagem. Nada aqui mexe no
   culto do dia.
   ============================================================================= */
import { useState } from 'react';
import { useApp, copiar } from '@/components/Shell';
import { Escolha, Pilula, Secao, tomDoStatus } from '@/components/escalas/Pecas';
import { IcCopiar, IcEnviar } from '@/components/Icones';
import { SITUACOES, hojeISO, linkDoVoluntario, nomeDe, type CultoExtra, type Status } from '@/lib/engine';
import { candidatosDoExtra, funcoesDoExtra, msgDoExtra, postosPreenchidos, tituloDoExtra } from '@/lib/culto-extra';
import { apagarEvento, mudarStatus, salvarPostoDoExtra, salvarRecadoDoExtra } from '@/lib/db';
import { aviseHumano } from '@/lib/erros';
import { confirmar } from '@/lib/confirmar';
import { cont } from '@/lib/plural';

export default function CultosExtras() {
  const { S } = useApp();
  const hoje = hojeISO();
  const lista = (S?.extras || []).filter(x => x.data >= hoje);
  if (!lista.length) return null;
  return (
    <Secao titulo="Culto a mais no mesmo dia" id="extras">
      <div className="es-ec-dias">
        {lista.map(x => <CartaoDoExtra key={x.cultoId} x={x} />)}
      </div>
    </Secao>
  );
}

function CartaoDoExtra({ x }: { x: CultoExtra }) {
  const { S, recarregar, aviso, base, equipe } = useApp();
  const [ocupado, setOcupado] = useState(false);
  if (!equipe) return null;

  const cheios = postosPreenchidos(S, x);
  const semResposta = cheios.filter(f => (x.slots[f.nome]?.status || 'pendente') === 'pendente').length;
  const furos = cheios.filter(f => ['recusado', 'furou'].includes(x.slots[f.nome]?.status || '')).length;
  const link = linkDoVoluntario(base, equipe.slug, 'confirmar');
  const texto = msgDoExtra(S, x, { link });

  const estado = !cheios.length
    ? { tom: 'warn' as const, txt: 'ninguém escalado' }
    : furos ? { tom: 'bad' as const, txt: `${cont(furos, 'vaga aberta', 'vagas abertas')}` }
    : semResposta ? { tom: 'warn' as const, txt: `${semResposta} sem resposta` }
    : { tom: 'ok' as const, txt: 'tudo confirmado' };

  async function fazer(acao: () => Promise<void>, feito?: string) {
    setOcupado(true);
    try { await acao(); await recarregar(); if (feito) aviso(feito); }
    catch (e) { aviso(aviseHumano(e, 'salvar')); try { await recarregar(); } catch { /* a tela avisa sozinha */ } }
    finally { setOcupado(false); }
  }

  async function tirar() {
    if (!await confirmar({
      titulo: `Tirar ${x.evento} da escala?`,
      texto: 'A escala desse culto sai junto. O culto do dia não muda.',
      acao: 'Tirar', perigo: true,
    })) return;
    await fazer(() => apagarEvento(x.cultoId), `${x.evento} saiu da escala`);
  }

  return (
    <details className="es-ec-dia" id={`x${x.cultoId}`} open>
      <summary>
        <b className="es-ec-dia-tit">{tituloDoExtra(x)}</b>
        <span className="es-ec-dia-sub">
          {cheios.length ? cont(cheios.length, 'posto', 'postos') : 'nenhum posto ainda'} · culto a mais neste dia
        </span>
        <span className="es-ec-dia-est"><Pilula tom={estado.tom}>{estado.txt}</Pilula></span>
      </summary>

      <div className="es-ec-dia-corpo">
        <label className="es-campo es-ec-recado">
          <span>Recado deste culto</span>
          <input className="es-ctl" enterKeyHint="done" defaultValue={x.obs || ''} disabled={ocupado}
            placeholder="ex: chegar 9h"
            onBlur={e => {
              const v = e.target.value.trim();
              if (v !== (x.obs || '').trim()) void fazer(() => salvarRecadoDoExtra(x.cultoId, equipe.id, v), 'Recado salvo');
            }} />
          <small>Vai na mensagem e no link de quem está escalado neste culto.</small>
        </label>

        {/* posto vazio aqui não é alarme (ao contrário do dia): ele só não
            entra neste culto. Por isso o campo vazio é neutro. */}
        {funcoesDoExtra(S).map(f => {
          const sl = x.slots[f.nome];
          const st = (sl?.status || 'pendente') as Status;
          const cand = candidatosDoExtra(S, x, f.nome);
          return (
            <div className="es-ec-posto" key={f.nome}>
              <span className="es-ec-fn">{f.nome}</span>
              <span className="es-ec-quem">
                <Escolha forma="campo" valor={sl?.vid || ''} vazia={false} desabilitado={ocupado || !f.id}
                  rotulo={`Quem faz ${f.nome} no ${x.evento}`}
                  mostra={sl?.vid ? nomeDe(S, sl.vid) : 'não entra neste culto'}
                  aoMudar={v => fazer(() => salvarPostoDoExtra(x.cultoId, f.id!, v || null))}>
                  <option value="">não entra neste culto</option>
                  {cand.map(c => (
                    <option key={c.id} value={c.id}>
                      {[c.pode ? 'pode' : '', c.nome,
                        c.naRegular ? `no culto do dia (${c.naRegular})` : '',
                        c.noExtra ? `já em ${c.noExtra}` : ''].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </Escolha>
              </span>
              {sl?.vid && (
                <span className="es-ec-extra">
                  <span className="es-ec-sit">
                    <Escolha forma="pill" tom={tomDoStatus(st)} valor={st} desabilitado={ocupado}
                      rotulo={`Situação de ${nomeDe(S, sl.vid)} em ${f.nome} no ${x.evento}`}
                      mostra={SITUACOES.find(s => s.v === st)?.rot || st}
                      aoMudar={v => fazer(() => mudarStatus(x.cultoId, f.id!, sl.vid!, v as Status))}>
                      {SITUACOES.map(s => <option key={s.v} value={s.v}>{s.rot}</option>)}
                    </Escolha>
                  </span>
                </span>
              )}
            </div>
          );
        })}

        {!!cheios.length && (
          <div className="es-mg">
            <ul className="es-mg-lista">
              <li className="es-mg-linha">
                <span className="es-mg-tit">
                  <b>Mensagem deste culto</b>
                  <small>{cont(cheios.length, 'posto', 'postos')} · para o grupo geral e os grupos das áreas</small>
                </span>
                <span className="es-mg-acoes">
                  <a className="es-btn es-peq es-zap" target="_blank" rel="noopener"
                    href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
                    aria-label={`Abrir o WhatsApp com a mensagem do ${x.evento}`}>
                    <IcEnviar />WhatsApp
                  </a>
                  <button type="button" className="es-btn es-txt es-peq"
                    aria-label={`Copiar a mensagem do ${x.evento}`}
                    onClick={() => { void copiar(texto, aviso, 'Copiado. Cole no grupo.'); }}>
                    <IcCopiar />Copiar
                  </button>
                </span>
                <details className="es-mg-texto">
                  <summary aria-label={`Ver a mensagem do ${x.evento}`}>Ver a mensagem</summary>
                  <pre className="es-msg">{texto}</pre>
                </details>
              </li>
            </ul>
          </div>
        )}

        <div className="es-linha es-ec-tirar">
          <button className="es-btn es-txt es-peq es-perigo" disabled={ocupado} onClick={tirar}>
            Tirar {x.evento} da escala
          </button>
        </div>
      </div>
    </details>
  );
}
