'use client';

/* O "começa em 2 h 15 min" que anda sozinho. O servidor manda o texto já
   certo (a página funciona sem JavaScript); aqui ele só é refeito a cada 15
   segundos com a mesma conta (lib/links/agenda.ts, contagem). Quando a hora
   chega, avisa a página (evento "lk:chegou") para o Relogio pedir a versão
   nova: o topo troca de "próximo culto" para "agora" sem ninguém recarregar. */
import { useEffect, useState } from 'react';
import { contagem } from '@/lib/links/agenda';

export const CHEGOU = 'lk:chegou';

export function ContagemViva({ alvo, texto }: { alvo: string; texto: string }) {
  const [agora, setAgora] = useState(texto);
  useEffect(() => {
    const quando = new Date(alvo);
    if (!Number.isFinite(quando.getTime())) return;
    let avisou = false;
    const conta = () => {
      const c = contagem(quando, new Date());
      setAgora(c.texto);
      if (c.segundos === 0 && !avisou) {
        avisou = true;
        window.dispatchEvent(new Event(CHEGOU));
      }
    };
    conta();
    const id = window.setInterval(conta, 15_000);
    return () => window.clearInterval(id);
  }, [alvo]);
  return <span>{agora}</span>;
}
