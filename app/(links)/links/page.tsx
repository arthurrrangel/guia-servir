import type { Metadata, Viewport } from 'next';
import { PaginaLinks } from '@/components/links/PaginaLinks';
import { paginaDeAgora } from '@/lib/links/servidor';
import { IGREJA } from '@/lib/igreja';
import { og } from '@/lib/site/meta';

/* =============================================================================
   guiachurch.com/links · A PORTA DA BIO · 05/12/2026

   Substitui o Linktree do @guiachurch. A página decide sozinha o que vai no
   topo pela hora de Brasília (lib/links/destaques.ts): ao vivo › culto
   acontecendo › culto em até 3 h › campanha fixada › evento em até 3 dias ›
   a mensagem depois do culto › o próximo culto. Evento que passou some.

   Guardada por 60 s (ISR) e refeita no navegador quando fica velha
   (components/links/Relogio.tsx). Fora da busca do Google de propósito: é um
   menu de atalhos, e quem procura a igreja deve cair na home.
   ============================================================================= */
export const revalidate = 60;

const DESCRICAO = `${IGREJA.cultoDia} às ${IGREJA.cultoHora}, ${IGREJA.bairro}. O culto ao vivo, a última mensagem, os próximos eventos, ofertas e como chegar, num lugar só.`;

export const metadata: Metadata = {
  title: { absolute: 'GUIA Church · Links' },
  description: DESCRICAO,
  alternates: { canonical: '/links' },
  robots: { index: false, follow: true },
  openGraph: og('igreja', '/links', 'GUIA Church · Existe um lugar para você', DESCRICAO, '/og.jpg', 'GUIA Church, Barra da Tijuca'),
};

/* a barra do navegador na cor do fundo: claro e escuro pelo aparelho; na Virada, o creme da noite */
export async function generateViewport(): Promise<Viewport> {
  const { tema } = await paginaDeAgora();
  const base = { width: 'device-width', initialScale: 1, viewportFit: 'cover' as const };
  if (tema === 'virada-2027') return { ...base, themeColor: '#f5e8d6', colorScheme: 'light' };
  return {
    ...base,
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#f5f5f2' },
      { media: '(prefers-color-scheme: dark)', color: '#111113' },
    ],
    colorScheme: 'light dark',
  };
}

export default async function Links() {
  const pagina = await paginaDeAgora();
  return <PaginaLinks pagina={pagina} />;
}
