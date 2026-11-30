'use client';

import { useEffect, useRef, useState } from 'react';
import { SONDA, capa, capas, noYouTube, player } from '@/lib/site/tv';
import { foiPedida } from '@/lib/site/tv-pedido';

/* =============================================================================
   O PLAYER DA GUIA CHURCH TV · 30/11/2026

   A capa do culto com o play da casa; o player do YouTube só entra quando
   precisa. Três caminhos, e o motivo de cada um:

   1. COMPUTADOR (Chrome, Edge, Firefox): a página abre só com a capa. Nada
      do YouTube é carregado até o clique. O clique traz o player já tocando.
   2. CELULAR, TABLET E SAFARI: nesses, um vídeo com som só começa se o toque
      for NO próprio player (a regra é do navegador). Com a capa na frente, o
      primeiro toque traria o player parado e a pessoa teria de tocar de novo.
      Então o player vem sozinho, logo depois de a página assentar, e a capa
      sai da frente quando ele chega: um toque só, e é o play de verdade.
      Enquanto ele vem, a capa mostra o anel de "carregando", não o play da casa.
   3. VEIO DA GRADE (lib/site/tv-pedido.ts): o toque na grade já foi o play,
      e o player nasce tocando onde o navegador deixa.

   A CAPA SÓ SAI QUANDO O PLAYER CHEGOU DE VERDADE. O quadro de outro site
   avisa que "carregou" mesmo quando o que carregou foi uma página de erro
   (YouTube barrado na rede, por exemplo), e a capa sairia da frente de um
   quadro preto. Por isso, junto com o player, vai uma sonda ao mesmo
   servidor (lib/site/tv.ts, SONDA): a capa sai quando o quadro carregou E a
   sonda respondeu.

   QUANDO O PLAYER NÃO VEM, a capa volta a ser o que ela é sem JavaScript: um
   link para o vídeo no YouTube, com a pílula dizendo isso.
     · a sonda falhou (YouTube barrado, sem internet): o quadro é desmontado.
       Se a internet voltar, a página tenta de novo sozinha.
     · passaram 8 segundos (rede lenta): o link fica valendo, mas o quadro
       continua vindo; se chegar, a capa sai e o player assume. Se nesse meio
       tempo a pessoa seguir o link, o quadro é desmontado (não toca por baixo).

   Com modificador (Ctrl, Cmd) a capa abre o YouTube em outra aba, como
   qualquer link. E ela nunca fica na frente de um player pronto.
   ============================================================================= */

type Fase = 'capa' | 'vindo' | 'no-ar' | 'sem-player';
const PRAZO_MS = 8000;

/* o navegador só deixa o vídeo com som começar com o toque dentro do player */
const pedeToqueNoPlayer = () =>
  typeof window !== 'undefined' && (!!window.matchMedia?.('(hover: none), (pointer: coarse)').matches || /Apple/.test(navigator.vendor || ''));

type JanelaOciosa = Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };

export default function Player({ id, titulo }: { id: string; titulo: string }) {
  const [fase, setFase] = useState<Fase>('capa');
  const [tocando, setTocando] = useState(false);     /* o player foi pedido já tocando */
  const [carregou, setCarregou] = useState(false);   /* o quadro avisou que carregou */
  const [responde, setResponde] = useState(false);   /* o YouTube respondeu à sonda */
  const [demorou, setDemorou] = useState(false);     /* passou do prazo e o player ainda não chegou */
  const [capaFora, setCapaFora] = useState(false);
  const quadro = useRef<HTMLIFrameElement>(null);
  const aCapa = useRef<HTMLAnchorElement>(null);
  const querFoco = useRef(false);
  const direto = useRef(false);                      /* aqui o play é o do próprio player (caminho 2) */
  const faseAgora = useRef<Fase>('capa');
  faseAgora.current = fase;

  /* como a página abre: tocando (veio da grade), com o player a caminho (toque), ou só a capa */
  useEffect(() => {
    direto.current = pedeToqueNoPlayer();
    if (foiPedida(id)) { querFoco.current = true; setTocando(true); setFase('vindo'); return; }
    if (!direto.current) return;
    const trazer = () => setFase(f => (f === 'capa' ? 'vindo' : f));
    const w = window as JanelaOciosa;
    if (w.requestIdleCallback) { const h = w.requestIdleCallback(trazer, { timeout: 1200 }); return () => w.cancelIdleCallback?.(h); }
    const t = window.setTimeout(trazer, 500);
    return () => window.clearTimeout(t);
  }, [id]);

  /* enquanto o player vem: a sonda, e o prazo */
  useEffect(() => {
    if (fase !== 'vindo') return;
    let vale = true;
    fetch(SONDA, { mode: 'no-cors', cache: 'no-store' }).then(
      () => { if (vale) setResponde(true); },
      () => { if (vale) setFase('sem-player'); },
    );
    const t = window.setTimeout(() => { if (vale) setDemorou(true); }, PRAZO_MS);
    return () => { vale = false; window.clearTimeout(t); };
  }, [fase]);

  /* chegou de verdade: o quadro carregou e o YouTube respondeu. O foco vai para o
     player se a pessoa pediu o play, ou se estava na capa (ela vai sair do caminho) */
  useEffect(() => {
    if (fase !== 'vindo' || !carregou || !responde) return;
    setFase('no-ar');
    if (querFoco.current || document.activeElement === aCapa.current) quadro.current?.focus({ preventScroll: true });
  }, [fase, carregou, responde]);

  /* a capa sai depois do esmaecer (com "reduzir movimento" não há transição: o relógio decide) */
  useEffect(() => {
    if (fase !== 'no-ar') return;
    const t = window.setTimeout(() => setCapaFora(true), 450);
    return () => window.clearTimeout(t);
  }, [fase]);

  /* sem player por falta de rede: quando ela volta, a página tenta de novo */
  useEffect(() => {
    if (fase !== 'sem-player') return;
    const voltar = () => { setCarregou(false); setResponde(false); setDemorou(false); setTocando(false); setFase(direto.current ? 'vindo' : 'capa'); };
    window.addEventListener('online', voltar);
    return () => window.removeEventListener('online', voltar);
  }, [fase]);

  /* o play da casa: traz o player já tocando; se ele já vem vindo, o foco vai para ele quando chegar */
  function pedirPlayer() {
    const f = faseAgora.current;
    if (f === 'sem-player' || f === 'no-ar') return;
    querFoco.current = true;
    if (f === 'capa') { setTocando(true); setFase('vindo'); }
  }

  /* o player não vem (ou está demorando): a capa é só o link para o YouTube */
  const fora = fase === 'sem-player' || (fase === 'vindo' && demorou);

  function aoTocar(e: React.MouseEvent<HTMLAnchorElement>) {
    if (fora || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      /* a pessoa foi ver no YouTube (o link segue). Se o player daqui ainda vinha, pedido
         já tocando, ele é desmontado: senão chegaria depois e tocaria por baixo da outra aba */
      if (faseAgora.current === 'vindo' && tocando) setFase('sem-player');
      return;
    }
    e.preventDefault();
    pedirPlayer();
  }

  /* a grade pede o play da mensagem que já está na tela (components/tv/Grade.tsx) */
  useEffect(() => {
    const ouvir = (e: Event) => { if ((e as CustomEvent<string>).detail === id) pedirPlayer(); };
    window.addEventListener('guia-tv-tocar', ouvir);
    return () => window.removeEventListener('guia-tv-tocar', ouvir);
    /* pedirPlayer só usa refs e os setters do estado: a primeira versão dela serve para sempre */
  }, [id]);

  /* o que a capa mostra: o play da casa, o anel de quem está vindo, ou o caminho para o YouTube */
  const modo = fase === 'no-ar' ? 'no-ar' : fora ? 'fora' : fase === 'vindo' ? 'vindo' : 'capa';
  return (
    <div className={`tv-player ${modo}`}>
      {(fase === 'vindo' || fase === 'no-ar') && (
        <iframe
          ref={quadro}
          className="tv-quadro"
          src={player(id, tocando)}
          title={`Vídeo: ${titulo}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setCarregou(true)}
        />
      )}
      {!capaFora && (
        <a
          ref={aCapa}
          className="tv-capa"
          href={noYouTube(id)}
          target="_blank"
          rel="noreferrer"
          onClick={aoTocar}
          aria-label={fora ? `Assistir no YouTube: ${titulo}` : `Assistir: ${titulo}`}
          aria-hidden={fase === 'no-ar' ? true : undefined}
          tabIndex={fase === 'no-ar' ? -1 : undefined}
        >
          <img src={capa(id, 'g')} srcSet={capas(id)} sizes="(max-width: 1499px) 100vw, 1400px" width={1280} height={720} alt="" decoding="async" fetchPriority="high" />
          <span className="tv-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false"><path d="M8.2 5.6v12.8a.8.8 0 0 0 1.2.7l10.4-6.4a.8.8 0 0 0 0-1.4L9.4 4.9a.8.8 0 0 0-1.2.7Z" fill="currentColor" /></svg>
            {fora ? 'Assistir no YouTube' : 'Assistir'}
          </span>
          <span className="tv-vindo" aria-hidden="true" />
        </a>
      )}
      {/* para quem não vê a pílula mudar */}
      <p className="s-so-leitor" role="status">
        {fase === 'sem-player' ? 'O player não carregou aqui. O vídeo abre no YouTube.' : fora ? 'O player está demorando. O vídeo também abre no YouTube.' : ''}
      </p>
    </div>
  );
}
