import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { IGREJA, SITE_IGREJA } from '@/lib/igreja';
import { capa, type Mensagem } from '@/lib/site/tv';
import { mensagens, umaMensagem } from '@/lib/site/tv-fonte';
import { Schema } from '@/components/site/Schema';
import Pagina from '@/components/tv/Pagina';

/* =============================================================================
   /tv/<id> — A PÁGINA DE UMA MENSAGEM · 30/11/2026

   O endereço que se manda no WhatsApp: abre com aquela mensagem no player, e a
   prévia do link é a capa dela, com o título. O id é o do vídeo no YouTube.

   Só abre vídeo do canal da casa: os da lista do canal e, para um culto mais
   antigo, o que o YouTube confirmar que é dele (lib/site/tv-fonte.ts). Id de
   outro canal, ou inventado, dá 404.

   As páginas das mensagens da lista saem prontas no build; as outras são
   feitas no primeiro pedido e guardadas. Todas se refazem a cada 15 minutos.
   ============================================================================= */
export const revalidate = 900;

export async function generateStaticParams() {
  return (await mensagens()).lista.map(m => ({ id: m.id }));
}

/* a frase que descreve a mensagem, só com o que o título do canal disse */
function descricaoDe(m: Mensagem): string {
  const oQue = m.culto === 'Follow' ? 'Culto Follow' : m.culto ? `Culto de ${m.culto}` : 'Mensagem';
  return `${oQue} da ${IGREJA.nome}${m.pregador ? `, com ${m.pregador}` : ''}${m.data ? `, em ${m.data}` : ''}. Assista na ${IGREJA.canalNome}.`;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const m = await umaMensagem((await params).id);
  if (!m) return { title: { absolute: 'Página não encontrada' }, robots: { index: false, follow: true } };
  const titulo = `${m.titulo} · ${IGREJA.canalNome}`;
  const descricao = descricaoDe(m);
  return {
    title: { absolute: titulo },
    description: descricao,
    alternates: { canonical: `/tv/${m.id}` },
    openGraph: {
      siteName: IGREJA.nome, type: 'video.other', locale: 'pt_BR', title: titulo, description: descricao,
      url: `${SITE_IGREJA}/tv/${m.id}`,
      images: [{ url: capa(m.id, 'g'), width: 1280, height: 720, alt: m.titulo }],
    },
  };
}

export default async function PaginaDaMensagem({ params }: { params: Promise<{ id: string }> }) {
  const m = await umaMensagem((await params).id);
  if (!m) notFound();
  const { lista } = await mensagens();
  return (
    <>
      {/* o Google pede nome, capa e data de envio; sem a data (vídeo fora da lista do canal), não vai */}
      {m.publicado && (
        <Schema dados={{
          '@context': 'https://schema.org', '@type': 'VideoObject',
          name: m.titulo, description: m.descricao || descricaoDe(m),
          thumbnailUrl: [`${SITE_IGREJA}${capa(m.id, 'g')}`], uploadDate: m.publicado,
          embedUrl: `https://www.youtube.com/embed/${m.id}`, url: `${SITE_IGREJA}/tv/${m.id}`,
          inLanguage: 'pt-BR', isFamilyFriendly: true,
          publisher: { '@type': 'Church', name: IGREJA.nome, url: SITE_IGREJA },
        }} />
      )}
      <Pagina atual={m} lista={lista} inicio={false} />
    </>
  );
}
