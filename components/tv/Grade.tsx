'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { capa, capas } from '@/lib/site/tv';
import { pedir } from '@/lib/site/tv-pedido';

/* =============================================================================
   A GRADE DAS MENSAGENS · 30/11/2026

   Cada cartão é um link para a página da mensagem (/tv/<id>): funciona sem
   JavaScript, abre em outra aba com Ctrl ou Cmd, e o Google segue. Com
   JavaScript, o toque também avisa que aquela mensagem é para tocar
   (lib/site/tv-pedido.ts), e a página seguinte já nasce com o player.

   A mensagem que está no player leva o selo "Na tela" e aria-current. Se a
   pessoa tocar nela estando na própria página dela, não há para onde ir: a
   página sobe até o player e ele começa (o evento "guia-tv-tocar").

   A PÁGINA SEGUINTE SÓ É BUSCADA QUANDO A PESSOA APONTA PARA O CARTÃO (mouse
   em cima, dedo encostando, foco do teclado). O <Link> do Next, sozinho,
   buscaria as doze assim que a grade entrasse na tela: 22 kB cada, 260 kB
   para quem talvez só queira a mensagem de cima.
   ============================================================================= */
export type Cartao = { id: string; titulo: string; linha: string };

export default function Grade({ lista, atual }: { lista: Cartao[]; atual: string }) {
  const caminho = usePathname();
  const router = useRouter();
  return (
    <ul className="tv-grade">
      {lista.map(m => {
        const naTela = m.id === atual;
        const destino = `/tv/${m.id}`;
        const adiantar = () => { if (caminho !== destino) router.prefetch(destino); };
        return (
          <li key={m.id}>
            <Link
              href={destino}
              prefetch={false}
              className={'tv-item' + (naTela ? ' na-tela' : '')}
              aria-current={naTela ? 'true' : undefined}
              onMouseEnter={adiantar}
              onTouchStart={adiantar}
              onFocus={adiantar}
              onClick={e => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                if (caminho === destino) {
                  e.preventDefault();
                  window.dispatchEvent(new CustomEvent('guia-tv-tocar', { detail: m.id }));
                  window.scrollTo({ top: 0 });
                  return;
                }
                pedir(m.id);
              }}
            >
              <span className="tv-item-capa">
                <img src={capa(m.id, 'm')} srcSet={capas(m.id)} sizes="(max-width: 999px) 46vw, 30vw" width={1280} height={720} alt="" loading="lazy" decoding="async" />
                {naTela
                  ? <span className="tv-selo">Na tela</span>
                  : <span className="tv-item-play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8.2 5.6v12.8a.8.8 0 0 0 1.2.7l10.4-6.4a.8.8 0 0 0 0-1.4L9.4 4.9a.8.8 0 0 0-1.2.7Z" fill="currentColor" /></svg></span>}
              </span>
              <span className="tv-item-t">{m.titulo}</span>
              {/* o " · " entre os trechos é o separador da casa (.s-sep, app/site.css): no celular vira quebra
                  de linha, e o ponto não sobra no fim nem no começo de uma linha do cartão estreito */}
              {m.linha && (
                <span className="tv-item-l">
                  {m.linha.split(' · ').map((trecho, i) => <Fragment key={i}>{i > 0 && <span className="s-sep"> · </span>}{trecho}</Fragment>)}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
