'use client';

/* O que a página /links faz no navegador, além de existir (ela funciona sem isto):

   1. A VISITA. Um aviso por abertura de página (sendBeacon) para
      /api/links/visita, com a origem já reduzida a um rótulo ("instagram",
      "whatsapp", "bio"...) e a campanha da URL. Nada que identifique a pessoa.
   2. A ORIGEM NOS CLIQUES. Todo link passa por /links/ir/<id>, que conta e
      redireciona. No momento do clique o link ganha ?o=<origem>&c=<campanha>
      &t=<topo>: o clique sabe de onde a visita veio e o que estava no topo.
      Sem JavaScript o /links/ir conta assim mesmo, pela origem do pedido.
   3. A PÁGINA NUNCA FICA VELHA. Ela é guardada por 60 s (ISR). Quem abre uma
      cópia antiga, quem deixa a aba aberta e quem volta para ela depois de um
      tempo recebe a versão de agora (router.refresh, sem recarregar nem perder
      a rolagem). Quando a contagem chega a zero, idem: o topo vira "agora" e,
      quando a transmissão começa, "ao vivo". */
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { limparRotulo, origem } from '@/lib/links/cliques';
import { CHEGOU } from './ContagemViva';

const IDADE_MAXIMA_MS = 90_000;
const DE_TEMPOS_EM_TEMPOS_MS = 3 * 60_000;
const AUSENCIA_MS = 5 * 60_000;

let visitaContada = false;

function rotulos(): { o: string; c: string | null } {
  const q = new URLSearchParams(location.search);
  return {
    o: origem(q, document.referrer || null, navigator.userAgent),
    c: limparRotulo(q.get('c') ?? q.get('utm_campaign')),
  };
}

export default function Relogio({ geradoEm }: { geradoEm: string }) {
  const router = useRouter();
  const visto = useRef(Date.now());

  /* 1 e 2: a visita, uma vez por abertura, e a origem no clique */
  useEffect(() => {
    const { o, c } = rotulos();
    if (!visitaContada) {
      visitaContada = true;
      const topo = document.querySelector<HTMLElement>('main.lk')?.dataset.topo ?? null;
      const corpo = JSON.stringify({ o, c, t: topo });
      try {
        const foi = navigator.sendBeacon?.('/api/links/visita', new Blob([corpo], { type: 'application/json' }));
        if (!foi) void fetch('/api/links/visita', { method: 'POST', body: corpo, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
      } catch {
        /* medir nunca quebra a página */
      }
    }
    const marcar = (ev: MouseEvent) => {
      const a = (ev.target as Element | null)?.closest?.('a[href^="/links/ir/"]') as HTMLAnchorElement | null;
      if (!a) return;
      const u = new URL(a.getAttribute('href') || '', location.origin);
      u.searchParams.set('o', o);
      if (c) u.searchParams.set('c', c);
      const topo = document.querySelector<HTMLElement>('main.lk')?.dataset.topo;
      if (topo) u.searchParams.set('t', topo);
      a.setAttribute('href', u.pathname + u.search);
    };
    document.addEventListener('click', marcar, true);
    document.addEventListener('auxclick', marcar, true);
    return () => {
      document.removeEventListener('click', marcar, true);
      document.removeEventListener('auxclick', marcar, true);
    };
  }, []);

  /* 3: a versão de agora */
  useEffect(() => {
    const atrasos: number[] = [];
    const pedir = (depoisDe: number) => atrasos.push(window.setTimeout(() => router.refresh(), depoisDe));

    /* uma cópia antiga: o primeiro pedido acorda a regeneração; o segundo já pega a
       nova. Chegando a nova, o geradoEm muda e o que estava marcado é desfeito. */
    const idade = Date.now() - Date.parse(geradoEm);
    if (Number.isFinite(idade) && idade > IDADE_MAXIMA_MS) {
      pedir(2_500);
      pedir(9_000);
    }

    const chegou = () => {
      pedir(4_000);
      pedir(65_000);
    };
    const periodico = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, DE_TEMPOS_EM_TEMPOS_MS);
    const voltou = () => {
      if (document.visibilityState === 'hidden') {
        visto.current = Date.now();
        return;
      }
      if (Date.now() - visto.current > AUSENCIA_MS) router.refresh();
    };
    window.addEventListener(CHEGOU, chegou);
    document.addEventListener('visibilitychange', voltou);
    return () => {
      atrasos.forEach((t) => window.clearTimeout(t));
      window.clearInterval(periodico);
      window.removeEventListener(CHEGOU, chegou);
      document.removeEventListener('visibilitychange', voltou);
    };
  }, [geradoEm, router]);

  return null;
}
