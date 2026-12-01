'use client';
/* =============================================================================
   O INGRESSO DA VIRADA: A CONTAGEM E AS VAGAS · 21/11/2026

   As duas partes vivas do cartão do ingresso (app/(igreja)/virada):
   · o relógio até as 19h30 do dia 31, no horário de Brasília (lib/virada.ts):
     dias, horas, minutos e segundos; durante a noite, "Está acontecendo.", e
     depois, a data ("31 de dezembro.");
   · as vagas, da consulta única da página (lib/virada-vagas.ts). Só aparecem
     com número verdadeiro do banco, e só quando dizem alguma coisa: a partir
     de 15 lugares ocupados, ou com 30 ou menos restando. Sem banco, nada.
   ============================================================================= */
import { useEffect, useState } from 'react';
import { Vozes } from '@/components/site/Blocos';
import { VIRADA, contagemDaVirada, fraseDaContagem, fraseDosInscritos, inscritosDe, relogioDaVirada, type Contagem } from '@/lib/virada';
import { atualizarVagas, lerVagas, ouvirVagas, type Vagas } from '@/lib/virada-vagas';

/* 21/11/2026, "quero mais chamativo e comercialmente atrativo": a contagem
   vira o relógio do ingresso, dias, horas, minutos e segundos, em quatro
   blocos de noite sobre o cartão claro. Até montar, os blocos mostram traços
   (o servidor não sabe a hora de quem abre); na noite, a frase do momento. */
const PARTES = [['d', 'dias'], ['h', 'horas'], ['m', 'min'], ['s', 'seg']] as const;

export function ContagemVirada({ id }: { id: string }) {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    const roda = () => setAgora(Date.now());
    roda();
    const t = window.setInterval(roda, 1000);
    return () => window.clearInterval(t);
  }, []);
  const c: Contagem | null = agora === null ? null : contagemDaVirada(agora);
  const r = agora === null ? null : relogioDaVirada(agora);
  const conta = !c || c.fase === 'antes' || c.fase === 'hoje';
  const f = conta ? null : fraseDaContagem(c!);
  return (
    <>
      {f
        ? <Vozes as="h2" id={id} className="s-h2 vr-conta-t" it={f.it}>{f.texto}</Vozes>
        : <Vozes as="h2" id={id} className="s-h2 vr-conta-t" it="começa em" semPonto>A virada começa em</Vozes>}
      {conta && (
        <div className="vr-relogio" role="timer"
             aria-label={r ? `Faltam ${r.d} dias, ${r.h} horas e ${r.m} minutos para as 19h30 de 31 de dezembro` : 'Contagem até 31 de dezembro, 19h30'}>
          {PARTES.map(([k, rot]) => (
            <div key={k} className="vr-relogio-c" aria-hidden="true">
              <b>{r ? String(r[k]).padStart(2, '0') : '––'}</b>
              <small>{rot}</small>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* O SELO DO HERÓI (22/11/2026, "pra mobile principalmente"): a urgência na
   primeira tela, com o ponto que pulsa. Até montar, o que é verdade sempre
   ("Reservas abertas"); durante e depois da noite, nada. */
export function SeloVirada() {
  const [c, setC] = useState<Contagem | null>(null);
  const v = useVagas();
  useEffect(() => {
    const roda = () => setC(contagemDaVirada(Date.now()));
    roda();
    const t = window.setInterval(roda, 60000);
    return () => window.clearInterval(t);
  }, []);
  if (c && (c.fase === 'agora' || c.fase === 'depois')) return null;
  const quando = !c ? 'Inscrições abertas'
    : c.fase === 'hoje' ? 'É hoje'
    : c.dias === 1 ? 'Falta 1 dia' : `Faltam ${c.dias} dias`;
  /* com o banco, quantos já se inscreveram; sem ele, a entrada franca */
  const n = v && v.restantes !== null ? inscritosDe(v.restantes) : 0;
  const depois = n > 0 ? (n === 1 ? '1 inscrito' : `${n} inscritos`) : 'entrada franca';
  return <span className="vr-selo"><i aria-hidden="true" />{`${quando} · ${depois}`}</span>;
}

/** as vagas da página, ao vivo: a consulta única e os avisos depois dela */
function useVagas(): Vagas | null {
  const [v, setV] = useState<Vagas | null>(null);
  useEffect(() => {
    let vivo = true;
    lerVagas().then(x => { if (vivo) setV(x); });
    const sai = ouvirVagas(x => setV(x));
    return () => { vivo = false; sai(); };
  }, []);
  return v;
}

/* O CONTADOR DE INSCRITOS (22/11/2026, "ir totalizando a quantidade de inscritos
   após eles irem se inscrevendo"): quantas pessoas já reservaram, de VIRADA.capacidade, com a
   barra enchendo; consulta de novo a cada meio minuto com a aba à vista. Só
   aparece com número verdadeiro do banco (a migração 118). */
export function InscritosVirada() {
  const v = useVagas();
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden) void atualizarVagas(); }, 30000);
    return () => window.clearInterval(t);
  }, []);
  if (!v || v.restantes === null) return null;
  const n = inscritosDe(v.restantes);
  const f = fraseDosInscritos(v.restantes);
  const cheio = Math.min(100, Math.max(n > 0 ? 3 : 0, (n / VIRADA.capacidade) * 100));
  return (
    <div className={'vr-inscritos' + (v.restantes <= 30 ? ' poucas' : '')} role="status" aria-live="polite">
      <p className="vr-inscritos-t"><b>{f.forte}</b> · {f.resto}</p>
      <span className="vr-inscritos-barra" aria-hidden="true"><span style={{ width: `${cheio}%` }} /></span>
      <p className="vr-inscritos-max">{`Máximo de ${VIRADA.capacidade} inscritos`}</p>
    </div>
  );
}
