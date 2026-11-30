import type { Metadata } from 'next';
import { og } from '@/lib/site/meta';
import { IGREJA, SITE_IGREJA } from '@/lib/igreja';
import { CANAL } from '@/lib/site/tv';
import { mensagens } from '@/lib/site/tv-fonte';
import { Schema } from '@/components/site/Schema';
import Pagina from '@/components/tv/Pagina';

/* =============================================================================
   /tv — A GUIA CHURCH TV · 30/11/2026

   "Gostaria de adicionar no nosso site a aba do Guia Church TV, aonde a
   pessoa consegue assistir as pregações pelo próprio site" (Arthur, com o
   canal: youtube.com/@guiachurchtv).

   A página mostra a mensagem mais recente do canal no player e as
   anteriores na grade; cada uma tem a página dela (/tv/<id>). A lista vem do
   feed público do canal (lib/site/tv.ts e lib/site/tv-fonte.ts) e a página se
   refaz a cada 15 minutos: culto novo no canal aparece aqui sozinho.

   O endereço /tv já existiu (até 11/10/2026, uma tela só) e desde então
   redirecionava para a faixa "ao vivo" de /cultos; voltou a ser página.
   ============================================================================= */
export const revalidate = 900;

const DESCRICAO = `Assista às mensagens da ${IGREJA.nome}: o culto ao vivo todo ${IGREJA.cultoDia.toLowerCase()}, às ${IGREJA.cultoHora}, e as pregações anteriores, pra ver de novo quando quiser.`;

export const metadata: Metadata = {
  /* sem o "· GUIA Church" do modelo: o nome do canal já traz o da casa */
  title: { absolute: `${IGREJA.canalNome} · A mensagem de domingo` },
  description: DESCRICAO,
  alternates: { canonical: '/tv' },
  openGraph: og('igreja', '/tv', IGREJA.canalNome, `Ao vivo todo ${IGREJA.cultoDia.toLowerCase()}, às ${IGREJA.cultoHora}, e pra ver de novo quando quiser.`, '/og-tv.jpg'),
};

export default async function Tv() {
  const { lista } = await mensagens();
  return (
    <>
      <Schema dados={{
        '@context': 'https://schema.org', '@type': 'CollectionPage',
        name: IGREJA.canalNome, description: DESCRICAO, url: `${SITE_IGREJA}/tv`, inLanguage: 'pt-BR',
        isPartOf: { '@type': 'WebSite', name: IGREJA.nome, url: SITE_IGREJA },
        about: { '@type': 'Church', name: IGREJA.nome, url: SITE_IGREJA, sameAs: [CANAL.url] },
        mainEntity: {
          '@type': 'ItemList', numberOfItems: lista.length,
          itemListElement: lista.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.titulo, url: `${SITE_IGREJA}/tv/${m.id}` })),
        },
      }} />
      <Pagina atual={lista[0]} lista={lista} inicio />
    </>
  );
}
