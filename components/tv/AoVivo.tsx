'use client';

import { useEffect, useState } from 'react';
import { IGREJA } from '@/lib/igreja';
import { CANAL } from '@/lib/site/tv';
import { cultoNaTv } from '@/lib/site/relogio';

/* =============================================================================
   "AO VIVO AGORA" · 30/11/2026

   No domingo de manhã, quem abre a GUIA Church TV quer o culto que está
   acontecendo, não o da semana passada. Da meia hora antes do culto até o
   fim dele, a página mostra esta chamada, que leva à transmissão no YouTube
   (o endereço /live do canal: o YouTube abre a transmissão que estiver no
   ar e, sem nenhuma, a página do canal).

   É a agenda da casa, conferida no relógio de Brasília (lib/site/relogio.ts),
   não uma leitura do canal: o feed público não diz se há transmissão no ar.
   No servidor não sai nada (sem divergência de hidratação); aparece depois
   de montar e se atualiza a cada minuto.
   ============================================================================= */
export default function AoVivo() {
  const [estado, setEstado] = useState<'antes' | 'agora' | null>(null);
  useEffect(() => {
    const ver = () => setEstado(cultoNaTv(new Date()));
    ver();
    const t = window.setInterval(ver, 60000);
    return () => window.clearInterval(t);
  }, []);
  if (!estado) return null;
  return (
    <a className="tv-vivo" href={CANAL.aoVivo} target="_blank" rel="noreferrer">
      <i aria-hidden="true" />
      <b>{estado === 'agora' ? 'Ao vivo agora' : `Hoje, às ${IGREJA.cultoHora}, ao vivo`}</b>
      <span>Assistir no YouTube</span>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </a>
  );
}
